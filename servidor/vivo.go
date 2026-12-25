package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/coder/websocket"
)

/*
Trabajo en vivo. Cada pizarra abierta es una Sala: el documento en memoria y quienes están conectados.

El servidor decide el orden: aplica los cambios según llegan y se los reenvía a los demás. Cada elemento
(trazo, texto, gráfica…) se guarda entero y gana el último cambio, así que dos personas pueden trabajar a la vez
sin pisarse salvo que muevan exactamente el mismo elemento.

Mensajes (JSON) — de la página:
	hola {token, clave, nombre}         primero siempre
	ops  {n, ops}                       cambios; se responde ok {n}
	cur  {p, x, y} / viva {…}           cursor y trazo a medio hacer: se reenvían y no se guardan
*/

type Op struct {
	O     string          `json:"o"` // i: elemento · x: borrar elemento · p: página · q: quitar página
	P     string          `json:"p"`
	I     string          `json:"i,omitempty"`
	Z     float64         `json:"z"`
	BG    string          `json:"bg,omitempty"`
	Board string          `json:"board,omitempty"`
	D     json.RawMessage `json:"d,omitempty"`
}

type Elem struct {
	ID string          `json:"id"`
	Z  float64         `json:"z"`
	D  json.RawMessage `json:"d"`
}

type Pagina struct {
	ID    string           `json:"id"`
	BG    string           `json:"bg"`
	Board string           `json:"board"`
	Z     float64          `json:"z"`
	Items map[string]*Elem `json:"-"`
	Lista []*Elem          `json:"items"`
}

const (
	maxElem     = 1 << 20
	maxDoc      = 16 << 20
	maxElems    = 30000
	maxPaginas  = 300
	maxMensaje  = 3 << 20
	maxPersonas = 80
)

type Con struct {
	c      *websocket.Conn
	out    chan []byte
	cerrar context.CancelFunc
	K      int64
	UID    int64
	Clave  string
	Nombre string
	Quien  string // lo manda la página de un invitado, para reconocerlo si se le corta la conexión
	Base   string // lo que permite el enlace
	Rol    string // lo que puede hacer ahora (ver clase.go)
	Mano   bool
}

type Sala struct {
	mu      sync.Mutex
	id      string
	paginas map[string]*Pagina
	bytes   int64
	elems   int
	cons    map[*Con]bool
	sucio   bool
	borrada bool
	nextK   int64
	clase   Clase
	texto   []byte // las páginas en JSON; nil si algo cambió desde que se armó

	carga    sync.Once
	errCarga error
	entrando int        // quienes están entrando (con Salas.mu): mientras haya, no se descarga
	disco    sync.Mutex // una escritura a la vez; se toma antes que mu

	// Con disco tomado (ver versiones.go): cuándo se apartó la última versión y qué tiene doc.json.
	ultVersion           int64
	discoPag, discoElems int
}

type Salas struct {
	app *App
	mu  sync.Mutex
	m   map[string]*Sala
}

func (ss *Salas) ruta(id string) string {
	return filepath.Join(ss.app.store.dirPizarra(id), "doc.json")
}

// tomar abre la sala, leyendo el documento la primera vez, y evita que se descargue hasta llamar a la función que
// devuelve. Leer una pizarra grande no detiene a las demás: Salas.mu solo se toma un instante.
func (ss *Salas) tomar(id string) (*Sala, func(), error) {
	ss.mu.Lock()
	s := ss.m[id]
	if s == nil {
		s = &Sala{id: id, paginas: map[string]*Pagina{}, cons: map[*Con]bool{}}
		ss.m[id] = s
	}
	s.entrando++
	ss.mu.Unlock()
	listo := func() {
		ss.mu.Lock()
		s.entrando--
		if s.errCarga != nil && ss.m[id] == s {
			delete(ss.m, id) // que el próximo intento vuelva a leer
		}
		ss.mu.Unlock()
	}
	s.carga.Do(func() { s.errCarga = s.leer(ss.ruta(id)) })
	if s.errCarga != nil {
		listo()
		return nil, nil, s.errCarga
	}
	return s, listo, nil
}

// entrar mete la conexión en la sala.
func (ss *Salas) entrar(id string, c *Con) (*Sala, error) {
	s, listo, err := ss.tomar(id)
	if err != nil {
		return nil, err
	}
	defer listo()
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.borrada {
		return nil, errors.New("borrada")
	}
	if len(s.cons) >= maxPersonas {
		return nil, errLlena
	}
	s.nextK++
	c.K = s.nextK
	s.cons[c] = true
	c.Rol = s.rolDe(c)
	c.mandar(s.estado(c))
	s.difundir(map[string]any{"t": "entra", "quien": persona(c)}, c)
	return s, nil
}

func (s *Sala) leer(ruta string) error {
	b, err := os.ReadFile(ruta)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	err = s.cargarDoc(b)
	s.discoPag, s.discoElems = len(s.paginas), s.elems
	return err
}

func (s *Sala) cargarDoc(b []byte) error {
	var d struct{ Paginas []*Pagina }
	if err := json.Unmarshal(b, &d); err != nil {
		return err
	}
	for _, p := range d.Paginas {
		p.Items = make(map[string]*Elem, len(p.Lista))
		for _, e := range p.Lista {
			p.Items[e.ID] = e
			s.bytes += int64(len(e.D))
			s.elems++
		}
		p.Lista = nil
		s.paginas[p.ID] = p
	}
	return nil
}

var errLlena = errors.New("llena")

func persona(c *Con) map[string]any {
	return map[string]any{"k": c.K, "nombre": c.Nombre, "rol": c.Rol, "cuenta": c.UID != 0, "mano": c.Mano}
}

// listado ordena páginas y elementos. Con s.mu tomado.
func (s *Sala) listado() []*Pagina {
	ps := make([]*Pagina, 0, len(s.paginas))
	for _, p := range s.paginas {
		q := *p
		q.Lista = make([]*Elem, 0, len(p.Items))
		for _, e := range p.Items {
			q.Lista = append(q.Lista, e)
		}
		sort.Slice(q.Lista, func(i, j int) bool {
			a, b := q.Lista[i], q.Lista[j]
			return a.Z < b.Z || (a.Z == b.Z && a.ID < b.ID)
		})
		ps = append(ps, &q)
	}
	sort.Slice(ps, func(i, j int) bool { return ps[i].Z < ps[j].Z || (ps[i].Z == ps[j].Z && ps[i].ID < ps[j].ID) })
	return ps
}

// enTexto da las páginas en JSON. Los elementos ya son JSON válido, así que se copian sin volver a interpretarlos,
// y el resultado sirve para todos los que entren mientras nadie cambie nada. Con s.mu tomado.
func (s *Sala) enTexto() []byte {
	if s.texto != nil {
		return s.texto
	}
	b := make([]byte, 0, s.bytes+int64(s.elems)*70+int64(len(s.paginas))*120+2)
	b = append(b, '[')
	for i, p := range s.listado() {
		if i > 0 {
			b = append(b, ',')
		}
		// Los id y los fondos solo tienen letras, números, - y _ (ver aplicar).
		b = append(append(b, `{"id":"`...), p.ID...)
		b = append(append(b, `","bg":"`...), p.BG...)
		b = append(append(b, `","board":"`...), p.Board...)
		b = strconv.AppendFloat(append(b, `","z":`...), p.Z, 'g', -1, 64)
		b = append(b, `,"items":[`...)
		for j, e := range p.Lista {
			if j > 0 {
				b = append(b, ',')
			}
			b = append(append(b, `{"id":"`...), e.ID...)
			b = strconv.AppendFloat(append(b, `","z":`...), e.Z, 'g', -1, 64)
			b = append(append(append(b, `,"d":`...), e.D...), '}')
		}
		b = append(b, "]}"...)
	}
	s.texto = append(b, ']')
	return s.texto
}

func (s *Sala) estado(c *Con) []byte {
	gente := []map[string]any{}
	for o := range s.cons {
		if o != c {
			gente = append(gente, persona(o))
		}
	}
	b, _ := json.Marshal(map[string]any{"t": "estado", "k": c.K, "rol": c.Rol, "gente": gente, "clase": s.verClase(), "notas": true})
	return conPaginas(b, s.enTexto())
}

// conPaginas agrega "paginas" al final de un objeto JSON.
func conPaginas(obj, paginas []byte) []byte {
	out := make([]byte, 0, len(obj)+len(paginas)+12)
	out = append(out, obj[:len(obj)-1]...)
	if len(obj) > 2 {
		out = append(out, ',')
	}
	return append(append(append(out, `"paginas":`...), paginas...), '}')
}

func (c *Con) mandar(b []byte) {
	select {
	case c.out <- b:
	default: // no alcanza a leer: se corta y, al volver, recibe el estado completo
		c.cerrar()
	}
}

func (s *Sala) difundir(m any, menos *Con) {
	b, _ := json.Marshal(m)
	for o := range s.cons {
		if o != menos {
			o.mandar(b)
		}
	}
}

// efimero reenvía cursores y trazos a medio hacer; si alguien va atrasado, se los salta.
func (s *Sala) efimero(b []byte, menos *Con) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for o := range s.cons {
		if o != menos && len(o.out) < cap(o.out)/4 {
			o.mandar(b)
		}
	}
}

func (s *Sala) salir(c *Con) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.cons[c] {
		delete(s.cons, c)
		s.difundir(map[string]any{"t": "sale", "k": c.K}, nil)
		if s.clase.guia == c.K {
			s.clase.guia = 0
			s.avisarClase()
		}
	}
}

var (
	idRe    = regexp.MustCompile(`^[A-Za-z0-9_-]{1,40}$`)
	fondoRe = regexp.MustCompile(`^[a-z]{1,20}$`)
	srcRe   = regexp.MustCompile(`^a:[0-9a-f]{64}$`)
	tipos   = map[string]bool{"stroke": true, "line": true, "arrow": true, "rect": true, "ellipse": true, "triangle": true, "poly": true, "plane": true, "text": true, "math": true, "image": true, "nota": true}
)

func elemValido(d json.RawMessage) bool {
	if len(d) == 0 || len(d) > maxElem {
		return false
	}
	var e struct {
		T   string  `json:"t"`
		Src *string `json:"src"`
	}
	if json.Unmarshal(d, &e) != nil || !tipos[e.T] {
		return false
	}
	// Las imágenes solo pueden ser archivos de la propia pizarra, nunca direcciones de otros sitios.
	return (e.T == "image") == (e.Src != nil) && (e.Src == nil || srcRe.MatchString(*e.Src))
}

// aplicar cambia el documento. Con s.mu tomado. Devuelve false si el cambio no se aceptó.
func (s *Sala) aplicar(o Op) bool {
	if !idRe.MatchString(o.P) || math.IsNaN(o.Z) || math.IsInf(o.Z, 0) {
		return false
	}
	p := s.paginas[o.P]
	switch o.O {
	case "p":
		if !fondoRe.MatchString(o.BG) || !fondoRe.MatchString(o.Board) {
			return false
		}
		if p == nil {
			if len(s.paginas) >= maxPaginas {
				return false
			}
			p = &Pagina{ID: o.P, Items: map[string]*Elem{}}
			s.paginas[o.P] = p
		}
		p.BG, p.Board, p.Z = o.BG, o.Board, o.Z
	case "q":
		if p == nil {
			return true
		}
		if len(s.paginas) < 2 { // dos personas borrando a la vez no pueden dejarla sin páginas
			return false
		}
		for _, e := range p.Items {
			s.bytes -= int64(len(e.D))
			s.elems--
		}
		delete(s.paginas, o.P)
	case "i":
		if p == nil || !idRe.MatchString(o.I) || !elemValido(o.D) {
			return false
		}
		e := p.Items[o.I]
		crece := int64(len(o.D))
		if e != nil {
			crece -= int64(len(e.D))
		}
		if crece > 0 && s.bytes+crece > maxDoc || e == nil && s.elems >= maxElems {
			return false
		}
		if e == nil {
			s.elems++
		}
		s.bytes += crece
		p.Items[o.I] = &Elem{ID: o.I, Z: o.Z, D: o.D}
	case "x":
		if p == nil {
			return true
		}
		if e := p.Items[o.I]; e != nil {
			s.bytes -= int64(len(e.D))
			s.elems--
			delete(p.Items, o.I)
		}
	default:
		return false
	}
	s.sucio, s.texto = true, nil
	return true
}

func (s *Sala) ops(c *Con, n int64, ops []Op) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.borrada || !s.cons[c] {
		return
	}
	bien, rechazo := make([]Op, 0, len(ops)), c.Rol == rolVer
	if !rechazo {
		for _, o := range ops {
			if s.aplicar(o) {
				bien = append(bien, o)
			} else {
				rechazo = true
			}
		}
	}
	if len(bien) > 0 {
		s.difundir(map[string]any{"t": "ops", "k": c.K, "ops": bien}, c)
	}
	b, _ := json.Marshal(map[string]any{"t": "ok", "n": n, "lleno": s.bytes > maxDoc*9/10 || s.elems >= maxElems})
	c.mandar(b)
	if rechazo {
		c.mandar(s.estado(c)) // que su pantalla vuelva a coincidir con lo guardado
	}
}

/* ---------- guardar, permisos y borrar ---------- */

func (ss *Salas) todas() []*Sala {
	ss.mu.Lock()
	defer ss.mu.Unlock()
	out := make([]*Sala, 0, len(ss.m))
	for _, s := range ss.m {
		out = append(out, s)
	}
	return out
}

func (ss *Salas) GuardarTodo() {
	for _, s := range ss.todas() {
		s.revisarClase(func() string { p, _ := ss.app.store.Pizarra(s.id); return p.Nombre }, time.Now())
		if err := ss.guardar(s); err != nil {
			logf("No se pudo guardar la pizarra %s: %v", s.id, err)
			continue
		}
		if !s.disco.TryLock() { // otra escritura en curso: se descarga en la próxima vuelta
			continue
		}
		ss.mu.Lock()
		s.mu.Lock()
		if len(s.cons) == 0 && s.entrando == 0 && !s.sucio && ss.m[s.id] == s {
			delete(ss.m, s.id)
		}
		s.mu.Unlock()
		ss.mu.Unlock()
		s.disco.Unlock()
	}
}

// GuardarYa escribe en disco lo pendiente de una pizarra abierta.
func (ss *Salas) GuardarYa(id string) error {
	ss.mu.Lock()
	s := ss.m[id]
	ss.mu.Unlock()
	if s == nil {
		return nil
	}
	return ss.guardar(s)
}

// guardar toma una copia al instante y escribe sin el candado de la sala: el disco nunca frena a quienes dibujan.
func (ss *Salas) guardar(s *Sala) error {
	s.disco.Lock()
	defer s.disco.Unlock()
	s.mu.Lock()
	if !s.sucio || s.borrada {
		s.sucio = false
		s.mu.Unlock()
		return nil
	}
	b, n, elems := conPaginas([]byte("{}"), s.enTexto()), len(s.paginas), s.elems
	s.sucio = false
	s.mu.Unlock()
	ss.versionar(s, n, elems)

	err := os.MkdirAll(ss.app.store.dirPizarra(s.id), 0o700)
	if err == nil {
		err = escribirAtomico(ss.ruta(s.id), b)
	}
	s.mu.Lock()
	borrada := s.borrada
	if err != nil && !borrada {
		s.sucio = true
	}
	s.mu.Unlock()
	if borrada { // la borraron mientras se escribía
		os.RemoveAll(ss.app.store.dirPizarra(s.id))
		return nil
	}
	if err != nil {
		return err
	}
	ss.app.store.EditarPizarra(s.id, func(p *Pizarra) { p.Mod, p.Paginas, p.BytesDoc = nowMs(), n, int64(len(b)) })
	return nil
}

func (ss *Salas) CerrarTodo() {
	for _, s := range ss.todas() {
		s.mu.Lock()
		for c := range s.cons {
			c.cerrar()
		}
		s.mu.Unlock()
	}
}

func (ss *Salas) Gente(id string) int {
	ss.mu.Lock()
	s := ss.m[id]
	ss.mu.Unlock()
	if s == nil {
		return 0
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.cons)
}

// Permisos aplica en el acto un cambio de nombre o de enlace a quienes ya están dentro.
func (ss *Salas) Permisos(p Pizarra) {
	ss.mu.Lock()
	s := ss.m[p.ID]
	ss.mu.Unlock()
	if s == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for c := range s.cons {
		c.Base = acceso(p, c.UID, c.Clave)
		if c.Base == "" {
			b, _ := json.Marshal(map[string]any{"t": "fuera"})
			c.mandar(b)
			delete(s.cons, c)
			s.difundir(map[string]any{"t": "sale", "k": c.K}, nil)
			continue
		}
		rol := s.rolDe(c)
		if rol != c.Rol {
			c.Rol = rol
			s.difundir(map[string]any{"t": "quien", "quien": persona(c)}, c)
		}
		b, _ := json.Marshal(map[string]any{"t": "rol", "rol": rol, "nombre": p.Nombre})
		c.mandar(b)
	}
}

// Echar saca a todos porque la pizarra pasó a la papelera. Lo que falte por guardar se guarda igual.
func (ss *Salas) Echar(id string) {
	ss.mu.Lock()
	s := ss.m[id]
	ss.mu.Unlock()
	if s == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.difundir(map[string]any{"t": "borrada"}, nil)
	s.cons = map[*Con]bool{}
}

func (ss *Salas) Borrar(id string) {
	if !idRe.MatchString(id) { // nunca borrar fuera de la carpeta de una pizarra
		return
	}
	ss.mu.Lock()
	defer ss.mu.Unlock()
	if s := ss.m[id]; s != nil {
		s.mu.Lock()
		s.borrada = true
		s.difundir(map[string]any{"t": "borrada"}, nil)
		s.cons = map[*Con]bool{}
		s.mu.Unlock()
		delete(ss.m, id)
	}
	os.RemoveAll(ss.app.store.dirPizarra(id))
}

/* ---------- conexión ---------- */

type mensaje struct {
	T      string `json:"t"`
	Token  string `json:"token"`
	Clave  string `json:"clave"`
	Nombre string `json:"nombre"`
	N      int64  `json:"n"`
	Ops    []Op   `json:"ops"`
	K      any    `json:"k"` // lo pone el servidor; de una página no se acepta
	Quien  string `json:"quien"`

	// Modo clase (clase.go)
	Guiar  *bool  `json:"guiar"`
	SoloYo *bool  `json:"soloYo"`
	A      int64  `json:"a"`
	Puede  *bool  `json:"puede"`
	Seg    *int64 `json:"seg"`
	Arriba bool   `json:"arriba"`
}

func (a *App) ws(w http.ResponseWriter, r *http.Request) {
	var hosts []string
	for _, o := range a.cfg.AllowedOrigins {
		if u, err := url.Parse(o); err == nil {
			hosts = append(hosts, u.Host)
		}
	}
	ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: hosts, CompressionMode: websocket.CompressionNoContextTakeover})
	if err != nil {
		return
	}
	defer ws.CloseNow()
	ws.SetReadLimit(maxMensaje)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	hctx, hc := context.WithTimeout(ctx, 15*time.Second)
	_, b, err := ws.Read(hctx)
	hc()
	var h mensaje
	if err != nil || json.Unmarshal(b, &h) != nil || h.T != "hola" {
		return
	}
	adios := func(t string) {
		b, _ := json.Marshal(map[string]string{"t": t})
		c, f := context.WithTimeout(ctx, 5*time.Second)
		defer f()
		ws.Write(c, websocket.MessageText, b)
		ws.Close(websocket.StatusNormalClosure, "")
	}
	u, conCuenta := a.store.UserDeSesion(h.Token, a.cfg.SessionDays)
	p, ok := a.store.Pizarra(r.PathValue("id"))
	rol := ""
	if ok {
		rol = acceso(p, u.ID, h.Clave)
	}
	if rol == "" {
		if h.Token != "" && !conCuenta {
			adios("sesion") // la sesión venció: que entre otra vez
		} else {
			adios("fuera")
		}
		return
	}
	c := &Con{c: ws, out: make(chan []byte, 256), cerrar: cancel, UID: u.ID, Clave: h.Clave, Base: rol, Rol: rol, Nombre: u.Nombre}
	if idRe.MatchString(h.Quien) {
		c.Quien = h.Quien
	}
	if !conCuenta {
		if c.Nombre = limpiar(h.Nombre, 40); c.Nombre == "" {
			c.Nombre = "Invitado"
		}
	} else if rol != rolDueno {
		a.store.Recordar(u.ID, p.ID, h.Clave)
	}
	meta, _ := json.Marshal(map[string]any{"t": "ficha", "id": p.ID, "nombre": p.Nombre, "enlace": p.Enlace, "clave": p.Clave})
	c.mandar(meta)
	s, err := a.salas.entrar(p.ID, c)
	if err != nil {
		if err == errLlena {
			adios("llena")
		} else {
			logf("No se pudo abrir la pizarra %s: %v", p.ID, err)
			adios("error")
		}
		return
	}
	defer s.salir(c)
	// Si el permiso cambió justo mientras entraba, se aplica ahora.
	if q, ok := a.store.Pizarra(p.ID); !ok {
		a.salas.Echar(p.ID)
	} else if acceso(q, u.ID, h.Clave) != rol {
		a.salas.Permisos(q)
	}

	go func() { // escribe y mantiene viva la conexión (Cloudflare corta las que callan)
		defer cancel()
		t := time.NewTicker(25 * time.Second)
		defer t.Stop()
		for {
			var err error
			select {
			case <-ctx.Done():
				return
			case b := <-c.out:
				wc, f := context.WithTimeout(ctx, time.Minute)
				err = ws.Write(wc, websocket.MessageText, b)
				f()
			case <-t.C:
				pc, f := context.WithTimeout(ctx, 20*time.Second)
				err = ws.Ping(pc)
				f()
			}
			if err != nil {
				return
			}
		}
	}()

	fichas, ultima := 200.0, time.Now()
	for {
		_, b, err := ws.Read(ctx)
		if err != nil {
			return
		}
		now := time.Now()
		fichas = min(200, fichas+now.Sub(ultima).Seconds()*60) - 1
		ultima = now
		var m mensaje
		if !utf8.Valid(b) || json.Unmarshal(b, &m) != nil {
			return
		}
		switch m.T {
		case "ops":
			if fichas < -400 {
				return
			}
			s.ops(c, m.N, m.Ops)
		case "clase", "mano":
			if fichas < 0 {
				continue
			}
			if m.T == "mano" {
				s.mano(c, m.Arriba)
			} else {
				p, _ := a.store.Pizarra(p.ID)
				s.dirigir(c, m, p.Nombre)
			}
		case "cur", "viva":
			if fichas < 0 || len(b) > 64<<10 {
				continue
			}
			s.mu.Lock()
			ver, dentro := c.Rol == rolVer, s.cons[c]
			s.mu.Unlock()
			if !dentro || (m.T == "viva" && ver) {
				continue
			}
			// Se le agrega quién lo manda: {"k":7, …}
			b = bytes.TrimSpace(b)
			if m.K != nil || len(b) < 3 || b[0] != '{' {
				continue
			}
			out := strconv.AppendInt(append(make([]byte, 0, len(b)+16), `{"k":`...), c.K, 10)
			out = append(append(out, ','), b[1:]...)
			s.efimero(out, c)
		}
	}
}
