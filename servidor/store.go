package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strings"
	"sync"
)

/*
Sin base de datos: todo vive en memoria y se guarda en archivos con escritura atómica.

	data/core.json                      cuentas, sesiones y la ficha de cada pizarra
	data/pizarras/<id>/doc.json         páginas y elementos
	data/pizarras/<id>/archivos/<hash>  imágenes (el nombre es su SHA-256)
	data/pizarras/<id>/versiones/       copias anteriores (ver versiones.go)
*/

type Identidad struct {
	Proveedor string `json:"proveedor"`
	Sub       string `json:"sub"`
	Correo    string `json:"correo,omitempty"`
}

type User struct {
	ID          int64       `json:"id"`
	Usuario     string      `json:"usuario,omitempty"` // vacío si solo entra con Google, Facebook…
	Nombre      string      `json:"nombre"`
	Clave       string      `json:"clave,omitempty"`
	Identidades []Identidad `json:"identidades,omitempty"`
	Creado      int64       `json:"creado"`
	Carpetas    []string    `json:"carpetas,omitempty"`
}

type Sesion struct {
	UID    int64  `json:"uid"`
	Hash   string `json:"hash"`
	Creado int64  `json:"creado"`
	Visto  int64  `json:"visto"`
}

type Pizarra struct {
	ID        string `json:"id"`
	Dueno     int64  `json:"dueno"`
	Nombre    string `json:"nombre"`
	Enlace    string `json:"enlace"` // "" (solo el dueño) | "ver" | "editar"
	Clave     string `json:"clave"`  // parte secreta del enlace; cambiarla invalida los anteriores
	Creado    int64  `json:"creado"`
	Mod       int64  `json:"mod"`
	Paginas   int    `json:"paginas"`
	BytesDoc  int64  `json:"bytes_doc"`
	BytesImg  int64  `json:"bytes_img"`
	Mini      int64  `json:"mini,omitempty"` // cuándo se hizo la miniatura (0 = no tiene)
	BytesVer  int64  `json:"bytes_ver,omitempty"`
	Carpeta   string `json:"carpeta,omitempty"`   // una de User.Carpetas, o "" si está suelta
	Plantilla bool   `json:"plantilla,omitempty"` // sale entre las plantillas de su dueño
	Borrada   int64  `json:"borrada,omitempty"`   // cuándo pasó a la papelera (0 = no está en ella)
}

// Compartida recuerda qué pizarras ajenas abrió cada cuenta, y con qué clave.
type Compartida struct {
	UID     int64  `json:"uid"`
	Pizarra string `json:"pizarra"`
	Clave   string `json:"clave"`
	Visto   int64  `json:"visto"`
}

type core struct {
	Next        int64         `json:"next"`
	Users       []*User       `json:"users"`
	Sesiones    []*Sesion     `json:"sesiones"`
	Pizarras    []*Pizarra    `json:"pizarras"`
	Compartidas []*Compartida `json:"compartidas"`
}

type Store struct {
	dir         string
	mu          sync.Mutex
	next        int64
	users       map[int64]*User
	sesiones    map[string]*Sesion
	pizarras    map[string]*Pizarra
	compartidas []*Compartida
	sucio       bool
	saveMu      sync.Mutex
}

var (
	ErrExiste   = errors.New("ya existe")
	errNoExiste = errors.New("no existe")
	errMuchas   = errors.New("demasiadas")
)

func OpenStore(dir string) (*Store, error) {
	if err := os.MkdirAll(filepath.Join(dir, "pizarras"), 0o700); err != nil {
		return nil, err
	}
	s := &Store{dir: dir, users: map[int64]*User{}, sesiones: map[string]*Sesion{}, pizarras: map[string]*Pizarra{}}
	var c core
	b, err := os.ReadFile(filepath.Join(dir, "core.json"))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	if err == nil {
		if err := json.Unmarshal(b, &c); err != nil {
			return nil, fmt.Errorf("leyendo core.json: %w", err)
		}
	}
	s.next, s.compartidas = c.Next, c.Compartidas
	for _, u := range c.Users {
		s.users[u.ID] = u
	}
	for _, x := range c.Sesiones {
		s.sesiones[x.Hash] = x
	}
	for _, p := range c.Pizarras {
		s.pizarras[p.ID] = p
	}
	return s, nil
}

func escribirAtomico(path string, b []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		return err
	}
	_, err = tmp.Write(b)
	if err == nil {
		err = tmp.Sync()
	}
	if e := tmp.Close(); err == nil {
		err = e
	}
	if err == nil {
		err = os.Rename(tmp.Name(), path)
	}
	if err != nil {
		os.Remove(tmp.Name())
	}
	return err
}

func (s *Store) Flush() error {
	s.saveMu.Lock()
	defer s.saveMu.Unlock()
	s.mu.Lock()
	if !s.sucio {
		s.mu.Unlock()
		return nil
	}
	c := core{Next: s.next, Compartidas: s.compartidas}
	for _, u := range s.users {
		c.Users = append(c.Users, u)
	}
	for _, x := range s.sesiones {
		c.Sesiones = append(c.Sesiones, x)
	}
	for _, p := range s.pizarras {
		c.Pizarras = append(c.Pizarras, p)
	}
	sort.Slice(c.Users, func(i, j int) bool { return c.Users[i].ID < c.Users[j].ID })
	sort.Slice(c.Pizarras, func(i, j int) bool { return c.Pizarras[i].ID < c.Pizarras[j].ID })
	b, err := json.Marshal(c)
	s.sucio = false
	s.mu.Unlock()
	if err == nil {
		err = escribirAtomico(filepath.Join(s.dir, "core.json"), b)
	}
	if err != nil {
		s.mu.Lock()
		s.sucio = true
		s.mu.Unlock()
	}
	return err
}

/* ---------- cuentas ---------- */

func copiaUser(u *User) User {
	c := *u
	c.Identidades = append([]Identidad(nil), u.Identidades...)
	c.Carpetas = append([]string(nil), u.Carpetas...)
	return c
}

func (s *Store) User(id int64) (User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u := s.users[id]; u != nil {
		return copiaUser(u), true
	}
	return User{}, false
}

func (s *Store) porUsuario(n string) *User {
	for _, u := range s.users {
		if u.Usuario != "" && strings.EqualFold(u.Usuario, n) {
			return u
		}
	}
	return nil
}

func (s *Store) porIdentidad(prov, sub string) *User {
	for _, u := range s.users {
		for _, i := range u.Identidades {
			if i.Proveedor == prov && i.Sub == sub {
				return u
			}
		}
	}
	return nil
}

func (s *Store) UserPorUsuario(n string) (User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u := s.porUsuario(n); u != nil {
		return copiaUser(u), true
	}
	return User{}, false
}

func (s *Store) CrearUser(u User) (User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u.Usuario != "" && s.porUsuario(u.Usuario) != nil {
		return User{}, ErrExiste
	}
	s.next++
	u.ID, u.Creado = s.next, nowMs()
	s.users[u.ID] = &u
	s.sucio = true
	return copiaUser(&u), nil
}

// EntrarConIdentidad busca la cuenta de esa identidad. Si vincular != 0 la agrega a esa cuenta; si no existe, crea una.
func (s *Store) EntrarConIdentidad(i Identidad, nombre string, vincular int64) (User, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sucio = true
	u := s.porIdentidad(i.Proveedor, i.Sub)
	if vincular != 0 {
		yo := s.users[vincular]
		if yo == nil || (u != nil && u.ID != vincular) {
			return User{}, ErrExiste
		}
		if u == nil {
			yo.Identidades = append(yo.Identidades, i)
		}
		return copiaUser(yo), nil
	}
	if u == nil {
		s.next++
		u = &User{ID: s.next, Nombre: nombre, Identidades: []Identidad{i}, Creado: nowMs()}
		s.users[u.ID] = u
	}
	return copiaUser(u), nil
}

func (s *Store) EditarUser(id int64, f func(*User) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u := s.users[id]
	if u == nil {
		return errors.New("no existe")
	}
	s.sucio = true
	return f(u)
}

// BorrarUser quita la cuenta y todo lo suyo; devuelve los ids de sus pizarras para borrar los archivos.
func (s *Store) BorrarUser(id int64) []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.users, id)
	for h, x := range s.sesiones {
		if x.UID == id {
			delete(s.sesiones, h)
		}
	}
	var ids []string
	for pid, p := range s.pizarras {
		if p.Dueno == id {
			ids = append(ids, pid)
			delete(s.pizarras, pid)
		}
	}
	s.filtrarCompartidas(func(c *Compartida) bool { return c.UID != id && s.pizarras[c.Pizarra] != nil })
	s.sucio = true
	return ids
}

/* ---------- sesiones ---------- */

func (s *Store) CrearSesion(uid int64) string {
	t := randomToken(32)
	now := nowMs()
	s.mu.Lock()
	s.sesiones[sha256hex(t)] = &Sesion{UID: uid, Hash: sha256hex(t), Creado: now, Visto: now}
	s.sucio = true
	s.mu.Unlock()
	return t
}

func (s *Store) UserDeSesion(token string, dias int) (User, bool) {
	if token == "" || len(token) > 100 {
		return User{}, false
	}
	h := sha256hex(token)
	s.mu.Lock()
	defer s.mu.Unlock()
	x := s.sesiones[h]
	if x == nil {
		return User{}, false
	}
	u, now := s.users[x.UID], nowMs()
	if u == nil || now-x.Visto > int64(dias)*86400_000 {
		delete(s.sesiones, h)
		s.sucio = true
		return User{}, false
	}
	if now-x.Visto > 3600_000 {
		x.Visto = now
		s.sucio = true
	}
	return copiaUser(u), true
}

func (s *Store) BorrarSesiones(quitar func(*Sesion) bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for h, x := range s.sesiones {
		if quitar(x) {
			delete(s.sesiones, h)
			s.sucio = true
		}
	}
}

/* ---------- pizarras ---------- */

// Pizarra da una pizarra en uso; para las de la papelera es como si no existiera.
func (s *Store) Pizarra(id string) (Pizarra, bool) {
	p, ok := s.Cualquiera(id)
	if !ok || p.Borrada != 0 {
		return Pizarra{}, false
	}
	return p, true
}

// Cualquiera incluye las que están en la papelera.
func (s *Store) Cualquiera(id string) (Pizarra, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if p := s.pizarras[id]; p != nil {
		return *p, true
	}
	return Pizarra{}, false
}

// enUso cuenta las de una cuenta que no están en la papelera. Con s.mu tomado.
func (s *Store) enUso(uid int64) (n int) {
	for _, p := range s.pizarras {
		if p.Dueno == uid && p.Borrada == 0 {
			n++
		}
	}
	return
}

func (s *Store) CrearPizarra(uid int64, nombre string, max int) (Pizarra, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.enUso(uid) >= max {
		return Pizarra{}, errMuchas
	}
	p := &Pizarra{ID: randomToken(12), Dueno: uid, Nombre: nombre, Clave: randomToken(9), Creado: nowMs(), Mod: nowMs()}
	s.pizarras[p.ID] = p
	s.sucio = true
	return *p, nil
}

func (s *Store) EditarPizarra(id string, f func(*Pizarra)) (Pizarra, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.pizarras[id]
	if p == nil {
		return Pizarra{}, false
	}
	f(p)
	s.sucio = true
	return *p, true
}

func (s *Store) BorrarPizarra(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.pizarras, id)
	s.filtrarCompartidas(func(c *Compartida) bool { return c.Pizarra != id })
	s.sucio = true
}

/* ---------- papelera ---------- */

func (s *Store) Papelera(uid int64) (l []Pizarra) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, p := range s.pizarras {
		if p.Dueno == uid && p.Borrada != 0 {
			l = append(l, *p)
		}
	}
	sort.Slice(l, func(i, j int) bool { return l[i].Borrada > l[j].Borrada })
	return
}

func (s *Store) Recuperar(uid int64, id string, max int) (Pizarra, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.pizarras[id]
	if p == nil || p.Dueno != uid || p.Borrada == 0 {
		return Pizarra{}, errNoExiste
	}
	if s.enUso(uid) >= max {
		return Pizarra{}, errMuchas
	}
	p.Borrada, s.sucio = 0, true
	return *p, nil
}

// Vaciar quita para siempre las de la papelera que cumplan la condición; devuelve sus ids para borrar los archivos.
func (s *Store) Vaciar(cual func(Pizarra) bool) (ids []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, p := range s.pizarras {
		if p.Borrada != 0 && cual(*p) {
			ids = append(ids, id)
			delete(s.pizarras, id)
		}
	}
	if len(ids) > 0 {
		s.filtrarCompartidas(func(c *Compartida) bool { return s.pizarras[c.Pizarra] != nil })
		s.sucio = true
	}
	return
}

/* ---------- carpetas ---------- */

func (s *Store) CrearCarpeta(uid int64, n string, max int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u := s.users[uid]
	if u == nil {
		return errNoExiste
	}
	if tieneCarpeta(u, n) {
		return ErrExiste
	}
	if len(u.Carpetas) >= max {
		return errMuchas
	}
	u.Carpetas, s.sucio = append(u.Carpetas, n), true
	return nil
}

func tieneCarpeta(u *User, n string) bool {
	return slices.ContainsFunc(u.Carpetas, func(c string) bool { return strings.EqualFold(c, n) })
}

func (s *Store) RenombrarCarpeta(uid int64, antes, n string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	u := s.users[uid]
	if u == nil || !slices.Contains(u.Carpetas, antes) {
		return errNoExiste
	}
	if !strings.EqualFold(antes, n) && tieneCarpeta(u, n) {
		return ErrExiste
	}
	u.Carpetas[slices.Index(u.Carpetas, antes)] = n
	s.moverDe(uid, antes, n)
	return nil
}

func (s *Store) QuitarCarpeta(uid int64, n string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u := s.users[uid]; u != nil {
		u.Carpetas = slices.DeleteFunc(u.Carpetas, func(c string) bool { return c == n })
		s.moverDe(uid, n, "")
	}
}

func (s *Store) moverDe(uid int64, antes, n string) {
	for _, p := range s.pizarras {
		if p.Dueno == uid && p.Carpeta == antes {
			p.Carpeta = n
		}
	}
	s.sucio = true
}

func (s *Store) filtrarCompartidas(ok func(*Compartida) bool) {
	var out []*Compartida
	for _, c := range s.compartidas {
		if ok(c) {
			out = append(out, c)
		}
	}
	s.compartidas = out
}

func (s *Store) Recordar(uid int64, pid, clave string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sucio = true
	for _, c := range s.compartidas {
		if c.UID == uid && c.Pizarra == pid {
			c.Clave, c.Visto = clave, nowMs()
			return
		}
	}
	s.compartidas = append(s.compartidas, &Compartida{UID: uid, Pizarra: pid, Clave: clave, Visto: nowMs()})
}

func (s *Store) Olvidar(uid int64, pid string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.filtrarCompartidas(func(c *Compartida) bool { return c.UID != uid || c.Pizarra != pid })
	s.sucio = true
}

type CompartidaCon struct {
	Pizarra
	Autor string
}

func (s *Store) Listar(uid int64) (mias []Pizarra, otras []CompartidaCon) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, p := range s.pizarras {
		if p.Dueno == uid && p.Borrada == 0 {
			mias = append(mias, *p)
		}
	}
	for _, c := range s.compartidas {
		p := s.pizarras[c.Pizarra]
		if c.UID != uid || p == nil || p.Borrada != 0 || p.Dueno == uid || p.Enlace == "" || !igual(p.Clave, c.Clave) {
			continue
		}
		o := CompartidaCon{Pizarra: *p}
		if u := s.users[p.Dueno]; u != nil {
			o.Autor = u.Nombre
		}
		otras = append(otras, o)
	}
	sort.Slice(mias, func(i, j int) bool { return mias[i].Mod > mias[j].Mod })
	sort.Slice(otras, func(i, j int) bool { return otras[i].Mod > otras[j].Mod })
	return
}

// Uso devuelve los bytes que ocupa una cuenta y los de todo el servicio.
func (s *Store) Uso(uid int64) (suyo, total int64) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, p := range s.pizarras {
		b := p.BytesDoc + p.BytesImg + p.BytesVer
		total += b
		if p.Dueno == uid {
			suyo += b
		}
	}
	return
}

func (s *Store) dirPizarra(id string) string { return filepath.Join(s.dir, "pizarras", id) }
