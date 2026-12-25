package main

import (
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"time"
)

var usuarioRe = regexp.MustCompile(`^[A-Za-z0-9._-]{3,32}$`)

type conUser func(http.ResponseWriter, *http.Request, User)

func token(r *http.Request) string {
	t, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok {
		return ""
	}
	return strings.TrimSpace(t)
}

func (a *App) quien(r *http.Request) (User, bool) {
	return a.store.UserDeSesion(token(r), a.cfg.SessionDays)
}

func (a *App) auth(h conUser) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, ok := a.quien(r)
		if !ok {
			jsonErr(w, 401, "Entra a tu cuenta.")
			return
		}
		h(w, r, u)
	}
}

func (a *App) verUser(u User) map[string]any {
	ids := []map[string]string{}
	for _, i := range u.Identidades {
		ids = append(ids, map[string]string{"proveedor": i.Proveedor, "correo": i.Correo})
	}
	suyo, _ := a.store.Uso(u.ID)
	return map[string]any{"id": u.ID, "usuario": u.Usuario, "nombre": u.Nombre, "tieneClave": u.Clave != "", "identidades": ids,
		"uso": suyo, "max": int64(a.cfg.MaxUsuarioMB) << 20}
}

func (a *App) sesion(w http.ResponseWriter, u User) {
	writeJSON(w, 200, map[string]any{"token": a.store.CrearSesion(u.ID), "yo": a.verUser(u)})
}

func (a *App) rutasCuenta(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/config", func(w http.ResponseWriter, r *http.Request) {
		ps := []map[string]string{}
		for _, id := range ordenProveedor {
			if p, ok := a.cfg.Proveedores[id]; ok {
				ps = append(ps, map[string]string{"id": p.ID, "nombre": p.Nombre, "cliente": p.Cliente, "url": p.Autorizar, "scope": p.Scope, "modo": p.Modo})
			}
		}
		writeJSON(w, 200, map[string]any{"proveedores": ps, "retorno": a.cfg.PagesURL})
	})
	mux.HandleFunc("POST /api/auth/registro", a.registro)
	mux.HandleFunc("POST /api/auth/entrar", a.entrar)
	mux.HandleFunc("POST /api/auth/externo", a.externo)
	mux.HandleFunc("POST /api/auth/salir", func(w http.ResponseWriter, r *http.Request) {
		h := sha256hex(token(r))
		a.store.BorrarSesiones(func(s *Sesion) bool { return s.Hash == h })
		writeJSON(w, 200, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/yo", a.auth(func(w http.ResponseWriter, r *http.Request, u User) { writeJSON(w, 200, a.verUser(u)) }))
	mux.HandleFunc("PATCH /api/yo", a.auth(a.editarYo))
	mux.HandleFunc("POST /api/yo/clave", a.auth(a.cambiarClave))
	mux.HandleFunc("POST /api/yo/borrar", a.auth(a.borrarYo))
	mux.HandleFunc("DELETE /api/yo/identidades/{p}", a.auth(a.desconectar))
}

const muchos = "Demasiados intentos. Espera unos minutos."

func (a *App) registro(w http.ResponseWriter, r *http.Request) {
	var b struct{ Usuario, Nombre, Clave string }
	if !leer(w, r, &b) {
		return
	}
	b.Usuario, b.Nombre = strings.TrimSpace(b.Usuario), limpiar(b.Nombre, 40)
	if !usuarioRe.MatchString(b.Usuario) {
		jsonErr(w, 400, "El usuario debe tener de 3 a 32 letras, números, puntos o guiones (sin espacios ni tildes).")
		return
	}
	if p := problemaClave(b.Clave); p != "" {
		jsonErr(w, 400, p)
		return
	}
	// Un salón entero comparte la misma IP: el límite deja registrarse a un curso completo.
	if !a.limiter.Sumar("reg:"+a.ip(r), 60, time.Hour) {
		jsonErr(w, 429, muchos)
		return
	}
	if b.Nombre == "" {
		b.Nombre = b.Usuario
	}
	if _, ya := a.store.UserPorUsuario(b.Usuario); ya {
		jsonErr(w, 409, "Ese usuario ya existe. Prueba con otro.")
		return
	}
	u, err := a.store.CrearUser(User{Usuario: b.Usuario, Nombre: b.Nombre, Clave: hashClave(b.Clave)})
	if err != nil {
		jsonErr(w, 409, "Ese usuario ya existe. Prueba con otro.")
		return
	}
	a.sesion(w, u)
}

func (a *App) entrar(w http.ResponseWriter, r *http.Request) {
	var b struct{ Usuario, Clave string }
	if !leer(w, r, &b) {
		return
	}
	kIP, kU, d := "ip:"+a.ip(r), "u:"+strings.ToLower(limpiar(b.Usuario, 64)), 15*time.Minute
	if a.limiter.Lleno(kIP, 60, d) || a.limiter.Lleno(kU, 8, d) {
		jsonErr(w, 429, muchos)
		return
	}
	u, ok := a.store.UserPorUsuario(strings.TrimSpace(b.Usuario))
	h := u.Clave
	if !ok || h == "" {
		h = claveFalsa()
	}
	if len(b.Clave) > 200 || !claveOK(b.Clave, h) || !ok {
		a.limiter.Sumar(kIP, 60, d)
		a.limiter.Sumar(kU, 8, d)
		jsonErr(w, 401, "Usuario o contraseña incorrectos.")
		return
	}
	a.limiter.Limpiar(kU)
	a.sesion(w, u)
}

func (a *App) externo(w http.ResponseWriter, r *http.Request) {
	var q pedidoExterno
	if !leer(w, r, &q) {
		return
	}
	if !a.limiter.Sumar("ext:"+a.ip(r), 120, 15*time.Minute) {
		jsonErr(w, 429, muchos)
		return
	}
	var vincular int64
	if token(r) != "" {
		yo, ok := a.quien(r)
		if !ok {
			jsonErr(w, 401, "Tu sesión venció. Entra otra vez.")
			return
		}
		vincular = yo.ID
	}
	p, err := a.identificar(r.Context(), q)
	if err != nil {
		logf("No se pudo entrar con %s: %v", limpiar(q.Proveedor, 20), err)
		jsonErr(w, 401, "No se pudo confirmar tu cuenta. Inténtalo otra vez.")
		return
	}
	nombre := limpiar(p.Nombre, 40)
	if nombre == "" {
		nombre = "Sin nombre"
	}
	u, err := a.store.EntrarConIdentidad(p.Identidad, nombre, vincular)
	if err != nil {
		jsonErr(w, 409, "Esa cuenta ya está conectada a otro usuario de Mi Pizarra.")
		return
	}
	if vincular != 0 {
		writeJSON(w, 200, map[string]any{"yo": a.verUser(u)})
		return
	}
	a.sesion(w, u)
}

func (a *App) editarYo(w http.ResponseWriter, r *http.Request, u User) {
	var b struct{ Nombre string }
	if !leer(w, r, &b) {
		return
	}
	n := limpiar(b.Nombre, 40)
	if n == "" {
		jsonErr(w, 400, "Escribe tu nombre.")
		return
	}
	a.store.EditarUser(u.ID, func(x *User) error { x.Nombre = n; return nil })
	u.Nombre = n
	writeJSON(w, 200, a.verUser(u))
}

// confirmarClave exige la contraseña actual en las cuentas que la tienen.
func (a *App) confirmarClave(w http.ResponseWriter, u User, clave string) bool {
	if u.Clave == "" {
		return true
	}
	k := "clave:" + sha256hex(u.Usuario)
	if a.limiter.Lleno(k, 8, 15*time.Minute) {
		jsonErr(w, 429, muchos)
		return false
	}
	if !claveOK(clave, u.Clave) {
		a.limiter.Sumar(k, 8, 15*time.Minute)
		jsonErr(w, 403, "La contraseña no es correcta.")
		return false
	}
	return true
}

func (a *App) cambiarClave(w http.ResponseWriter, r *http.Request, u User) {
	var b struct{ Actual, Nueva string }
	if !leer(w, r, &b) {
		return
	}
	if u.Usuario == "" {
		jsonErr(w, 400, "Tu cuenta no usa contraseña.")
		return
	}
	if p := problemaClave(b.Nueva); p != "" {
		jsonErr(w, 400, p)
		return
	}
	if !a.confirmarClave(w, u, b.Actual) {
		return
	}
	h := hashClave(b.Nueva)
	a.store.EditarUser(u.ID, func(x *User) error { x.Clave = h; return nil })
	esta := sha256hex(token(r))
	a.store.BorrarSesiones(func(s *Sesion) bool { return s.UID == u.ID && s.Hash != esta })
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) borrarYo(w http.ResponseWriter, r *http.Request, u User) {
	var b struct {
		Clave     string
		Confirmar bool
	}
	if !leer(w, r, &b) {
		return
	}
	if !b.Confirmar {
		jsonErr(w, 400, "Falta confirmar.")
		return
	}
	if !a.confirmarClave(w, u, b.Clave) {
		return
	}
	for _, id := range a.store.BorrarUser(u.ID) {
		a.salas.Borrar(id)
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) desconectar(w http.ResponseWriter, r *http.Request, u User) {
	p := r.PathValue("p")
	err := a.store.EditarUser(u.ID, func(x *User) error {
		if x.Clave == "" && len(x.Identidades) < 2 {
			return errors.New("única")
		}
		x.Identidades = slices.DeleteFunc(x.Identidades, func(i Identidad) bool { return i.Proveedor == p })
		return nil
	})
	if err != nil {
		jsonErr(w, 400, "Es tu única forma de entrar: conecta otra antes de quitarla.")
		return
	}
	u, _ = a.store.User(u.ID)
	writeJSON(w, 200, a.verUser(u))
}
