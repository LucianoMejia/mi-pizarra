package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"time"
)

const (
	maxPizarras = 300
	maxImagen   = 12 << 20
	maxMini     = 80 << 10
)

const (
	rolDueno  = "dueno"
	rolEditar = "editar"
	rolVer    = "ver"
)

// acceso dice qué puede hacer alguien: el dueño todo; los demás, lo que permita el enlace.
func acceso(p Pizarra, uid int64, clave string) string {
	if uid != 0 && uid == p.Dueno {
		return rolDueno
	}
	if (p.Enlace == rolVer || p.Enlace == rolEditar) && igual(clave, p.Clave) {
		return p.Enlace
	}
	return ""
}

func (a *App) ficha(p Pizarra, dueno bool) map[string]any {
	m := map[string]any{"id": p.ID, "nombre": p.Nombre, "creado": p.Creado, "mod": p.Mod, "paginas": p.Paginas, "enlace": p.Enlace, "clave": p.Clave, "mini": p.Mini, "carpeta": p.Carpeta, "plantilla": p.Plantilla, "gente": a.salas.Gente(p.ID)}
	if !dueno {
		delete(m, "creado")
		delete(m, "carpeta")
		delete(m, "plantilla")
	}
	return m
}

func (a *App) rutasPizarras(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/pizarras", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		mias, otras := a.store.Listar(u.ID)
		m, o := []map[string]any{}, []map[string]any{}
		for _, p := range mias {
			m = append(m, a.ficha(p, true))
		}
		for _, p := range otras {
			f := a.ficha(p.Pizarra, false)
			f["autor"] = p.Autor
			o = append(o, f)
		}
		c := u.Carpetas
		if c == nil {
			c = []string{}
		}
		writeJSON(w, 200, map[string]any{"mias": m, "compartidas": o, "carpetas": c, "papelera": len(a.store.Papelera(u.ID))})
	}))
	mux.HandleFunc("POST /api/pizarras", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		var b struct{ Nombre, Carpeta string }
		if !leer(w, r, &b) {
			return
		}
		if b.Nombre = limpiar(b.Nombre, 80); b.Nombre == "" {
			b.Nombre = "Pizarra sin título"
		}
		if b.Carpeta != "" && !slices.Contains(u.Carpetas, b.Carpeta) {
			jsonErr(w, 404, "Esa carpeta no existe.")
			return
		}
		p, err := a.store.CrearPizarra(u.ID, b.Nombre, maxPizarras)
		if err != nil {
			jsonErr(w, 409, "Llegaste al máximo de pizarras. Borra alguna que no uses.")
			return
		}
		if b.Carpeta != "" {
			p, _ = a.store.EditarPizarra(p.ID, func(x *Pizarra) { x.Carpeta = b.Carpeta })
		}
		writeJSON(w, 201, a.ficha(p, true))
	}))
	mux.HandleFunc("PATCH /api/pizarras/{id}", a.auth(a.editarPizarra))
	mux.HandleFunc("DELETE /api/pizarras/{id}", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		p, ok := a.mia(w, r, u)
		if !ok {
			return
		}
		if err := a.salas.GuardarYa(p.ID); err != nil {
			logf("No se pudo guardar la pizarra %s antes de borrarla: %v", p.ID, err)
		}
		p, ok = a.store.Pizarra(p.ID)
		if !ok { // la borraron desde otro lado mientras se guardaba
			writeJSON(w, 200, map[string]bool{"ok": true})
			return
		}
		if p.BytesDoc == 0 && p.BytesImg == 0 { // nunca tuvo nada
			a.store.BorrarPizarra(p.ID)
			a.salas.Borrar(p.ID)
		} else {
			a.store.EditarPizarra(p.ID, func(x *Pizarra) { x.Borrada = nowMs() })
			a.salas.Echar(p.ID)
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("DELETE /api/compartidas/{id}", a.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		a.store.Olvidar(u.ID, r.PathValue("id"))
		writeJSON(w, 200, map[string]bool{"ok": true})
	}))
	mux.HandleFunc("POST /api/pizarras/{id}/copiar", a.auth(a.copiarPizarra))
	a.rutasVersiones(mux)
	a.rutasPapelera(mux)
	a.rutasCarpetas(mux)
	mux.HandleFunc("GET /api/pizarras/{id}/doc", a.verDoc)
	mux.HandleFunc("PUT /api/pizarras/{id}/mini", a.subirMini)
	mux.HandleFunc("GET /api/pizarras/{id}/mini", a.bajarMini)
	mux.HandleFunc("PUT /api/pizarras/{id}/archivos/{hash}", a.subirImagen)
	mux.HandleFunc("GET /api/pizarras/{id}/archivos/{hash}", a.bajarImagen)
}

func (a *App) mia(w http.ResponseWriter, r *http.Request, u User) (Pizarra, bool) {
	p, ok := a.store.Pizarra(r.PathValue("id"))
	if !ok || p.Dueno != u.ID {
		jsonErr(w, 404, "Esa pizarra no existe.")
		return p, false
	}
	return p, true
}

func (a *App) editarPizarra(w http.ResponseWriter, r *http.Request, u User) {
	p, ok := a.mia(w, r, u)
	if !ok {
		return
	}
	var b struct {
		Nombre, Enlace, Carpeta *string
		Plantilla               *bool
		Renovar                 bool // enlace nuevo: los anteriores dejan de servir
	}
	if !leer(w, r, &b) {
		return
	}
	if b.Enlace != nil && *b.Enlace != "" && *b.Enlace != rolVer && *b.Enlace != rolEditar {
		jsonErr(w, 400, "Permiso inválido.")
		return
	}
	if b.Carpeta != nil && *b.Carpeta != "" && !slices.Contains(u.Carpetas, *b.Carpeta) {
		jsonErr(w, 404, "Esa carpeta no existe.")
		return
	}
	p, ok = a.store.EditarPizarra(p.ID, func(x *Pizarra) {
		if b.Plantilla != nil {
			x.Plantilla = *b.Plantilla
		}
		if b.Carpeta != nil {
			x.Carpeta = *b.Carpeta
		}
		if b.Nombre != nil {
			if n := limpiar(*b.Nombre, 80); n != "" {
				x.Nombre = n
			}
		}
		if b.Enlace != nil {
			x.Enlace = *b.Enlace
		}
		if b.Renovar {
			x.Clave = randomToken(9)
		}
	})
	if !ok {
		jsonErr(w, 404, "Esa pizarra no existe.")
		return
	}
	a.salas.Permisos(p)
	writeJSON(w, 200, a.ficha(p, true))
}

// copiarPizarra deja en la cuenta una copia propia, con sus imágenes. Sirve también para las compartidas.
func (a *App) copiarPizarra(w http.ResponseWriter, r *http.Request, u User) {
	p, ok := a.store.Pizarra(r.PathValue("id"))
	if !ok || acceso(p, u.ID, r.Header.Get("X-Clave")) == "" {
		jsonErr(w, 404, "Esa pizarra no existe.")
		return
	}
	if err := a.salas.GuardarYa(p.ID); err != nil {
		logf("No se pudo guardar la pizarra %s antes de copiarla: %v", p.ID, err)
		jsonErr(w, 500, "No se pudo copiar la pizarra.")
		return
	}
	p, _ = a.store.Pizarra(p.ID)
	doc, err := os.ReadFile(a.salas.ruta(p.ID))
	if err != nil && !os.IsNotExist(err) {
		logf("No se pudo copiar la pizarra %s: %v", p.ID, err)
		jsonErr(w, 500, "No se pudo copiar la pizarra.")
		return
	}
	a.copiar(w, u, p, doc, p.Paginas)
}

// copiar crea una pizarra nueva con ese contenido y las imágenes de p. Las versiones anteriores no se copian: son del dueño.
func (a *App) copiar(w http.ResponseWriter, u User, p Pizarra, doc []byte, paginas int) {
	suyo, total := a.store.Uso(u.ID)
	if n := int64(len(doc)) + p.BytesImg; suyo+n > int64(a.cfg.MaxUsuarioMB)<<20 || total+n > int64(a.cfg.MaxTotalMB)<<20 {
		jsonErr(w, 507, "No queda espacio en tu cuenta para la copia. Prueba a vaciar la papelera.")
		return
	}
	n, err := a.store.CrearPizarra(u.ID, limpiar(p.Nombre, 72)+" (copia)", maxPizarras)
	if err != nil {
		jsonErr(w, 409, "Llegaste al máximo de pizarras. Borra alguna que no uses.")
		return
	}
	mini := int64(0)
	if len(doc) > 0 {
		de, a1 := a.store.dirPizarra(p.ID), a.store.dirPizarra(n.ID)
		err := os.MkdirAll(a1, 0o700)
		if err == nil {
			err = escribirAtomico(filepath.Join(a1, "doc.json"), doc)
		}
		if _, e := os.Stat(filepath.Join(de, "archivos")); err == nil && e == nil {
			err = os.CopyFS(filepath.Join(a1, "archivos"), os.DirFS(filepath.Join(de, "archivos")))
		}
		if b, e := os.ReadFile(filepath.Join(de, "mini")); err == nil && e == nil && int64(len(doc)) == p.BytesDoc { // de otra versión no serviría
			if escribirAtomico(filepath.Join(a1, "mini"), b) == nil {
				mini = p.Mini
			}
		}
		if err != nil {
			logf("No se pudo copiar la pizarra %s: %v", p.ID, err)
			a.store.BorrarPizarra(n.ID)
			os.RemoveAll(a.store.dirPizarra(n.ID))
			jsonErr(w, 500, "No se pudo copiar la pizarra.")
			return
		}
	}
	n, _ = a.store.EditarPizarra(n.ID, func(x *Pizarra) {
		x.Paginas, x.BytesDoc, x.BytesImg, x.Mini = paginas, int64(len(doc)), p.BytesImg, mini
		if p.Dueno == u.ID {
			x.Carpeta = p.Carpeta
		}
	})
	writeJSON(w, 201, a.ficha(n, true))
}

/* ---------- miniatura para el inicio ---------- */

func (a *App) rolEn(r *http.Request) (Pizarra, string) {
	p, ok := a.store.Pizarra(r.PathValue("id"))
	if !ok {
		return p, ""
	}
	u, _ := a.quien(r)
	return p, acceso(p, u.ID, r.Header.Get("X-Clave"))
}

// verDoc entrega el contenido sin entrar a la pizarra: el inicio lo usa para hacer las miniaturas que falten.
func (a *App) verDoc(w http.ResponseWriter, r *http.Request) {
	p, rol := a.rolEn(r)
	if rol == "" {
		jsonErr(w, 404, "No encontrado.")
		return
	}
	if err := a.salas.GuardarYa(p.ID); err != nil {
		logf("No se pudo guardar la pizarra %s: %v", p.ID, err)
	}
	b, err := os.ReadFile(a.salas.ruta(p.ID))
	if err != nil {
		b = []byte(`{"paginas":[]}`)
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Write(b)
}

func (a *App) subirMini(w http.ResponseWriter, r *http.Request) {
	p, rol := a.rolEn(r)
	if rol == "" || rol == rolVer {
		jsonErr(w, 404, "No encontrado.")
		return
	}
	if !a.limiter.Sumar("mini:"+a.ip(r), 1500, time.Hour) {
		jsonErr(w, 429, muchos)
		return
	}
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxMini))
	if err != nil || tipoImagen(b) == "" {
		jsonErr(w, 400, "Imagen inválida.")
		return
	}
	dir := a.store.dirPizarra(p.ID)
	if err = os.MkdirAll(dir, 0o700); err == nil {
		err = escribirAtomico(filepath.Join(dir, "mini"), b)
	}
	if err != nil {
		logf("No se pudo guardar una miniatura: %v", err)
		jsonErr(w, 500, "No se pudo guardar la imagen.")
		return
	}
	t := nowMs()
	if _, ok := a.store.EditarPizarra(p.ID, func(x *Pizarra) { x.Mini = t }); !ok {
		os.RemoveAll(dir) // la borraron mientras subía
	}
	writeJSON(w, 200, map[string]int64{"mini": t})
}

func (a *App) bajarMini(w http.ResponseWriter, r *http.Request) {
	p, rol := a.rolEn(r)
	if rol == "" { // el dueño también ve las de su papelera
		if q, ok := a.store.Cualquiera(r.PathValue("id")); ok {
			if u, _ := a.quien(r); u.ID != 0 && u.ID == q.Dueno {
				p, rol = q, rolDueno
			}
		}
	}
	if rol == "" {
		jsonErr(w, 404, "No encontrado.")
		return
	}
	servirImagen(w, r, filepath.Join(a.store.dirPizarra(p.ID), "mini"))
}

/* ---------- imágenes ---------- */

var hashRe = regexp.MustCompile(`^[0-9a-f]{64}$`)

func (a *App) entradaImagen(w http.ResponseWriter, r *http.Request) (Pizarra, string, string, bool) {
	h := r.PathValue("hash")
	p, ok := a.store.Pizarra(r.PathValue("id"))
	u, _ := a.quien(r)
	rol := ""
	if ok {
		rol = acceso(p, u.ID, r.Header.Get("X-Clave"))
	}
	if rol == "" || !hashRe.MatchString(h) {
		jsonErr(w, 404, "No encontrado.")
		return p, "", "", false
	}
	return p, rol, filepath.Join(a.store.dirPizarra(p.ID), "archivos", h), true
}

func tipoImagen(b []byte) string {
	switch t := http.DetectContentType(b); t {
	case "image/png", "image/jpeg", "image/webp", "image/gif":
		return t
	}
	return ""
}

func (a *App) subirImagen(w http.ResponseWriter, r *http.Request) {
	p, rol, path, ok := a.entradaImagen(w, r)
	if !ok {
		return
	}
	if rol == rolVer {
		jsonErr(w, 403, "Solo puedes ver esta pizarra.")
		return
	}
	if _, err := os.Stat(path); err == nil {
		writeJSON(w, 200, map[string]bool{"ok": true})
		return
	}
	if !a.limiter.Sumar("img:"+a.ip(r), 1500, time.Hour) {
		jsonErr(w, 429, muchos)
		return
	}
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxImagen))
	if err != nil {
		jsonErr(w, 413, "La imagen es demasiado grande.")
		return
	}
	sum := sha256.Sum256(b)
	if hex.EncodeToString(sum[:]) != r.PathValue("hash") || tipoImagen(b) == "" {
		jsonErr(w, 400, "Imagen inválida.")
		return
	}
	suyo, total := a.store.Uso(p.Dueno)
	if suyo+int64(len(b)) > int64(a.cfg.MaxUsuarioMB)<<20 || total+int64(len(b)) > int64(a.cfg.MaxTotalMB)<<20 {
		jsonErr(w, 507, "No queda espacio para más imágenes en esta cuenta. Prueba a vaciar la papelera.")
		return
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err == nil {
		err = escribirAtomico(path, b)
	}
	if _, e := os.Stat(path); e != nil {
		logf("No se pudo guardar una imagen: %v", e)
		jsonErr(w, 500, "No se pudo guardar la imagen.")
		return
	}
	if _, ok := a.store.EditarPizarra(p.ID, func(x *Pizarra) { x.BytesImg += int64(len(b)) }); !ok {
		os.RemoveAll(a.store.dirPizarra(p.ID)) // la borraron mientras subía
	}
	writeJSON(w, 201, map[string]bool{"ok": true})
}

func (a *App) bajarImagen(w http.ResponseWriter, r *http.Request) {
	_, _, path, ok := a.entradaImagen(w, r)
	if !ok {
		return
	}
	servirImagen(w, r, path)
}

// Las direcciones cambian cuando cambia la imagen (hash o ?v=), así que el navegador puede guardarla siempre.
func servirImagen(w http.ResponseWriter, r *http.Request, path string) {
	b, err := os.ReadFile(path)
	if err != nil {
		jsonErr(w, 404, "No encontrado.")
		return
	}
	w.Header().Set("Content-Type", tipoImagen(b))
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(b))
}
