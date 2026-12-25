package main

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"time"
)

/*
Versiones anteriores. Antes de reemplazar el documento en el disco se aparta una copia comprimida:

	data/pizarras/<id>/versiones/<ms>-<páginas>-<elementos>.json.gz

Se aparta cuando pasaron 10 minutos desde la última, o antes si de golpe desapareció buena parte de lo dibujado.
Se conservan todas las de las últimas 24 horas, una por hora de la última semana y una por día hasta 60 días.
Solo el dueño las ve: pueden tener cosas que ya borró. Las imágenes no se copian, siguen en archivos/.
*/

const (
	cadaVersion    = 10 * 60_000
	minVersion     = 15_000 // ni con borrados grandes se apartan más seguido
	maxVersiones   = 150
	maxVersionesMB = 25
	hora           = 3600_000
	dia            = 24 * hora
)

type Version struct {
	T         int64 `json:"t"`
	Paginas   int   `json:"paginas"`
	Elementos int   `json:"elementos"`
	Bytes     int64 `json:"-"`
	archivo   string
}

var versionRe = regexp.MustCompile(`^(\d{13})-(\d+)-(\d+)\.json\.gz$`)

// versiones de una pizarra, de la más nueva a la más vieja.
func (s *Store) versiones(id string) []Version {
	dir := filepath.Join(s.dirPizarra(id), "versiones")
	l, _ := os.ReadDir(dir)
	out := []Version{}
	for _, f := range l {
		m := versionRe.FindStringSubmatch(f.Name())
		info, err := f.Info()
		if m == nil || err != nil {
			continue
		}
		v := Version{Bytes: info.Size(), archivo: filepath.Join(dir, f.Name())}
		v.T, _ = strconv.ParseInt(m[1], 10, 64)
		v.Paginas, _ = strconv.Atoi(m[2])
		v.Elementos, _ = strconv.Atoi(m[3])
		out = append(out, v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].T > out[j].T })
	return out
}

// sobran dice cuáles ya no hace falta conservar (recibe las versiones de la más nueva a la más vieja).
func sobran(l []Version, now int64) []Version {
	var fuera []Version
	var quedan int
	var bytes int64
	vistas := map[string]bool{}
	for _, v := range l {
		edad, tramo := now-v.T, ""
		switch {
		case edad > 60*dia:
			fuera = append(fuera, v)
			continue
		case edad > 7*dia:
			tramo = fmt.Sprint("d", v.T/dia)
		case edad > dia:
			tramo = fmt.Sprint("h", v.T/hora)
		}
		if tramo != "" && vistas[tramo] || quedan >= maxVersiones || quedan > 0 && bytes+v.Bytes > maxVersionesMB<<20 {
			fuera = append(fuera, v)
			continue
		}
		vistas[tramo] = true
		quedan++
		bytes += v.Bytes
	}
	return fuera
}

// apartar guarda doc como versión, con fecha t, y limpia las que sobran.
func (s *Store) apartar(id string, doc []byte, t int64, paginas, elems int) error {
	dir := filepath.Join(s.dirPizarra(id), "versiones")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	var z bytes.Buffer
	w := gzip.NewWriter(&z)
	w.Write(doc)
	if err := w.Close(); err != nil {
		return err
	}
	if err := escribirAtomico(filepath.Join(dir, fmt.Sprintf("%d-%d-%d.json.gz", t, paginas, elems)), z.Bytes()); err != nil {
		return err
	}
	l := s.versiones(id)
	var total int64
	for _, v := range l {
		total += v.Bytes
	}
	for _, v := range sobran(l, nowMs()) {
		if os.Remove(v.archivo) == nil {
			total -= v.Bytes
		}
	}
	s.EditarPizarra(id, func(p *Pizarra) { p.BytesVer = total })
	return nil
}

// versionar aparta lo que hay en el disco si ya toca. Se llama con s.disco tomado, justo antes de reemplazarlo.
func (ss *Salas) versionar(s *Sala, paginas, elems int) {
	st := ss.app.store
	if s.ultVersion == 0 {
		s.ultVersion = 1
		if l := st.versiones(s.id); len(l) > 0 {
			s.ultVersion = l[0].T
		}
	}
	antesPag, antesElems, now := s.discoPag, s.discoElems, nowMs()
	s.discoPag, s.discoElems = paginas, elems
	if antesElems == 0 { // no había nada que valga la pena recuperar
		if s.ultVersion == 1 {
			s.ultVersion = now
		}
		return
	}
	pasado := now - s.ultVersion
	perdida := paginas < antesPag || antesElems >= 8 && elems < antesElems*7/10
	if pasado < cadaVersion && !(perdida && pasado >= minVersion) {
		return
	}
	ruta := ss.ruta(s.id)
	info, err := os.Stat(ruta)
	if err != nil {
		return
	}
	b, err := os.ReadFile(ruta)
	if err == nil {
		t := max(info.ModTime().UnixMilli(), s.ultVersion+1)
		err = st.apartar(s.id, b, t, antesPag, antesElems)
	}
	if err != nil {
		logf("No se pudo apartar una versión de la pizarra %s: %v", s.id, err)
		return
	}
	s.ultVersion = now
}

func leerVersion(v Version) ([]byte, error) {
	f, err := os.Open(v.archivo)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	z, err := gzip.NewReader(f)
	if err != nil {
		return nil, err
	}
	return io.ReadAll(io.LimitReader(z, 4*maxDoc))
}

// Volver deja la pizarra como estaba en doc. Lo que hay ahora se aparta primero, así que también se puede deshacer.
func (ss *Salas) Volver(id string, doc []byte) error {
	nueva := &Sala{paginas: map[string]*Pagina{}}
	if err := nueva.cargarDoc(doc); err != nil {
		return err
	}
	if len(nueva.paginas) == 0 {
		return errors.New("versión vacía")
	}
	s, listo, err := ss.tomar(id)
	if err != nil {
		return err
	}
	defer listo()
	s.disco.Lock()
	defer s.disco.Unlock()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.borrada {
		return errors.New("borrada")
	}
	if s.elems > 0 {
		t := max(nowMs(), s.ultVersion+1)
		if err := ss.app.store.apartar(id, conPaginas([]byte("{}"), s.enTexto()), t, len(s.paginas), s.elems); err != nil {
			return err
		}
		s.ultVersion = t
	}
	s.paginas, s.bytes, s.elems, s.texto, s.sucio = nueva.paginas, nueva.bytes, nueva.elems, nil, true
	s.discoElems = 0 // lo de ahora ya quedó apartado
	for c := range s.cons {
		c.mandar(s.estado(c))
	}
	return nil
}

func (a *App) rutasVersiones(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/pizarras/{id}/versiones", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		if p, ok := a.mia(w, r, u); ok {
			writeJSON(w, 200, map[string]any{"versiones": a.store.versiones(p.ID)})
		}
	}))
	mux.HandleFunc("GET /api/pizarras/{id}/versiones/{t}", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		if _, b, ok := a.version(w, r, u); ok {
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Cache-Control", "private, max-age=86400")
			w.Write(b)
		}
	}))
	mux.HandleFunc("POST /api/pizarras/{id}/versiones/{t}/restaurar", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		p, b, ok := a.version(w, r, u)
		if !ok {
			return
		}
		err := a.salas.Volver(p.ID, b)
		if err == nil {
			err = a.salas.GuardarYa(p.ID)
		}
		if err != nil {
			logf("No se pudo volver a una versión de la pizarra %s: %v", p.ID, err)
			jsonErr(w, 500, "No se pudo recuperar esa versión.")
			return
		}
		p, _ = a.store.Pizarra(p.ID)
		writeJSON(w, 200, a.ficha(p, true))
	}))
	mux.HandleFunc("POST /api/pizarras/{id}/versiones/{t}/copiar", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		if p, b, ok := a.version(w, r, u); ok {
			var d struct{ Paginas []json.RawMessage }
			json.Unmarshal(b, &d)
			a.copiar(w, u, p, b, len(d.Paginas))
		}
	}))
}

func (a *App) version(w http.ResponseWriter, r *http.Request, u User) (Pizarra, []byte, bool) {
	p, ok := a.mia(w, r, u)
	if !ok {
		return p, nil, false
	}
	for _, v := range a.store.versiones(p.ID) {
		if strconv.FormatInt(v.T, 10) != r.PathValue("t") {
			continue
		}
		b, err := leerVersion(v)
		if err != nil {
			logf("No se pudo leer una versión de la pizarra %s: %v", p.ID, err)
			break
		}
		return p, b, true
	}
	jsonErr(w, 404, "Esa versión ya no está.")
	return p, nil, false
}

/* ---------- papelera ---------- */

const diasPapelera = 30

func (a *App) rutasPapelera(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/papelera", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		l := []map[string]any{}
		for _, p := range a.store.Papelera(u.ID) {
			l = append(l, map[string]any{"id": p.ID, "nombre": p.Nombre, "mini": p.Mini, "paginas": p.Paginas, "borrada": p.Borrada, "hasta": p.Borrada + diasPapelera*dia})
		}
		writeJSON(w, 200, map[string]any{"pizarras": l})
	}))
	mux.HandleFunc("POST /api/papelera/{id}/recuperar", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		p, err := a.store.Recuperar(u.ID, r.PathValue("id"), maxPizarras)
		if errors.Is(err, errMuchas) {
			jsonErr(w, 409, "Llegaste al máximo de pizarras. Borra alguna que no uses.")
		} else if err != nil {
			jsonErr(w, 404, "Esa pizarra ya no está en la papelera.")
		} else {
			writeJSON(w, 200, a.ficha(p, true))
		}
	}))
	mux.HandleFunc("DELETE /api/papelera/{id}", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		id := r.PathValue("id")
		a.vaciar(func(p Pizarra) bool { return p.Dueno == u.ID && p.ID == id })
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("DELETE /api/papelera", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		a.vaciar(func(p Pizarra) bool { return p.Dueno == u.ID })
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
}

// vaciar borra para siempre las pizarras de la papelera que cumplan la condición.
func (a *App) vaciar(cual func(Pizarra) bool) {
	for _, id := range a.store.Vaciar(cual) {
		a.salas.Borrar(id)
	}
}

func (a *App) VaciarViejas() {
	limite := time.Now().UnixMilli() - diasPapelera*dia
	a.vaciar(func(p Pizarra) bool { return p.Borrada < limite })
}

/* ---------- carpetas ---------- */

const maxCarpetas = 100

func (a *App) rutasCarpetas(mux *http.ServeMux) {
	mux.HandleFunc("POST /api/carpetas", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		var b struct{ Nombre string }
		if !leer(w, r, &b) {
			return
		}
		a.responderCarpeta(w, limpiar(b.Nombre, 40), func(n string) error { return a.store.CrearCarpeta(u.ID, n, maxCarpetas) })
	}))
	mux.HandleFunc("PATCH /api/carpetas", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		var b struct{ Antes, Nombre string }
		if !leer(w, r, &b) {
			return
		}
		a.responderCarpeta(w, limpiar(b.Nombre, 40), func(n string) error { return a.store.RenombrarCarpeta(u.ID, b.Antes, n) })
	}))
	mux.HandleFunc("DELETE /api/carpetas", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		a.store.QuitarCarpeta(u.ID, r.URL.Query().Get("nombre")) // sus pizarras vuelven al inicio
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
}

func (a *App) responderCarpeta(w http.ResponseWriter, n string, f func(string) error) {
	if n == "" {
		jsonErr(w, 400, "Escribe un nombre para la carpeta.")
		return
	}
	switch err := f(n); {
	case errors.Is(err, ErrExiste):
		jsonErr(w, 409, "Ya tienes una carpeta con ese nombre.")
	case errors.Is(err, errMuchas):
		jsonErr(w, 409, "Llegaste al máximo de carpetas.")
	case err != nil:
		jsonErr(w, 404, "Esa carpeta no existe.")
	default:
		writeJSON(w, 200, map[string]string{"nombre": n})
	}
}
