package main

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
)

const origen = "https://lucianomejia.github.io"

type J = map[string]any

type srv struct {
	t   *testing.T
	app *App
	url string
	dir string
}

func nuevo(t *testing.T, dir string, provs map[string]Proveedor) *srv {
	t.Helper()
	pbkdfIter = 1000
	app, err := NewApp(Config{DataDir: dir, PagesURL: origen + "/mi-pizarra/", AllowedOrigins: []string{origen}, SessionDays: 90, MaxUsuarioMB: 1, MaxTotalMB: 10, Proveedores: provs})
	if err != nil {
		t.Fatal(err)
	}
	h := httptest.NewServer(app.Handler())
	t.Cleanup(h.Close)
	return &srv{t, app, h.URL, dir}
}

func (s *srv) pedir(met, ruta, tok string, body any, extra ...string) (int, J) {
	s.t.Helper()
	var rd io.Reader
	if b, ok := body.([]byte); ok {
		rd = bytes.NewReader(b)
	} else if body != nil {
		b, _ := json.Marshal(body)
		rd = bytes.NewReader(b)
	}
	req, _ := http.NewRequest(met, s.url+ruta, rd)
	if tok != "" {
		req.Header.Set("Authorization", "Bearer "+tok)
	}
	for i := 0; i+1 < len(extra); i += 2 {
		req.Header.Set(extra[i], extra[i+1])
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		s.t.Fatal(err)
	}
	defer res.Body.Close()
	var j J
	json.NewDecoder(res.Body).Decode(&j)
	return res.StatusCode, j
}

func (s *srv) cuenta(u string) string {
	s.t.Helper()
	c, j := s.pedir("POST", "/api/auth/registro", "", J{"usuario": u, "nombre": strings.ToUpper(u), "clave": "clave1234"})
	if c != 200 {
		s.t.Fatal(c, j)
	}
	return j["token"].(string)
}

type cli struct {
	t *testing.T
	c *websocket.Conn
}

func (s *srv) conectar(id, tok, clave string, quien ...string) *cli {
	s.t.Helper()
	ctx, f := context.WithTimeout(context.Background(), 5*time.Second)
	defer f()
	c, _, err := websocket.Dial(ctx, s.url+"/ws/"+id, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {origen}}})
	if err != nil {
		s.t.Fatal(err)
	}
	c.SetReadLimit(20 << 20)
	s.t.Cleanup(func() { c.CloseNow() })
	x := &cli{s.t, c}
	x.enviar(J{"t": "hola", "token": tok, "clave": clave, "nombre": "Ana", "quien": strings.Join(quien, "")})
	return x
}

func (x *cli) enviar(m J) {
	x.t.Helper()
	b, _ := json.Marshal(m)
	ctx, f := context.WithTimeout(context.Background(), 5*time.Second)
	defer f()
	if err := x.c.Write(ctx, websocket.MessageText, b); err != nil {
		x.t.Fatal(err)
	}
}

// esperar lee hasta que llegue un mensaje de alguno de esos tipos.
func (x *cli) esperar(tipos ...string) J {
	x.t.Helper()
	ctx, f := context.WithTimeout(context.Background(), 5*time.Second)
	defer f()
	for {
		_, b, err := x.c.Read(ctx)
		if err != nil {
			x.t.Fatalf("esperando %q: %v", tipos, err)
		}
		var j J
		json.Unmarshal(b, &j)
		if t, _ := j["t"].(string); slices.Contains(tipos, t) {
			return j
		}
	}
}

func trazo(id string, z float64) J {
	return J{"o": "i", "p": "p1", "i": id, "z": z, "d": J{"t": "stroke", "c": "#000", "w": 3, "pts": [][]int{{0, 0}, {1, 1}}}}
}

var pagina = J{"o": "p", "p": "p1", "bg": "grid", "board": "white", "z": 1}

func items(e J) []any { return e["paginas"].([]any)[0].(J)["items"].([]any) }

func TestCuentas(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	tok := s.cuenta("jose")
	if c, _ := s.pedir("POST", "/api/auth/registro", "", J{"usuario": "JOSE", "clave": "clave1234"}); c != 409 {
		t.Fatal("usuario repetido", c)
	}
	if c, _ := s.pedir("POST", "/api/auth/registro", "", J{"usuario": "otro", "clave": "corta1"}); c != 400 {
		t.Fatal("clave corta", c)
	}
	if c, _ := s.pedir("POST", "/api/auth/entrar", "", J{"usuario": "Jose", "clave": "clave1234"}); c != 200 {
		t.Fatal(c)
	}
	if c, j := s.pedir("GET", "/api/yo", tok, nil); c != 200 || j["nombre"] != "JOSE" || j["clave"] != nil {
		t.Fatal(c, j)
	}
	if c, _ := s.pedir("GET", "/api/yo", "falso", nil); c != 401 {
		t.Fatal(c)
	}
	for i := 0; i < 8; i++ {
		s.pedir("POST", "/api/auth/entrar", "", J{"usuario": "jose", "clave": "mala12345"})
	}
	if c, _ := s.pedir("POST", "/api/auth/entrar", "", J{"usuario": "jose", "clave": "clave1234"}); c != 429 {
		t.Fatal("sin límite de intentos", c)
	}
	s.pedir("POST", "/api/auth/salir", tok, nil)
	if c, _ := s.pedir("GET", "/api/yo", tok, nil); c != 401 {
		t.Fatal("la sesión sigue viva", c)
	}
}

func TestVivoCompartirYPersistir(t *testing.T) {
	dir := t.TempDir()
	s := nuevo(t, dir, nil)
	jose, ana := s.cuenta("jose"), s.cuenta("ana")
	_, p := s.pedir("POST", "/api/pizarras", jose, J{"nombre": "Clase 1"})
	id, clave := p["id"].(string), p["clave"].(string)

	// Nadie más entra mientras no se comparta, ni con la clave.
	s.conectar(id, ana, clave).esperar("fuera")
	if c, _ := s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "editar"}); c != 404 {
		t.Fatal("otra cuenta pudo cambiar los permisos", c)
	}

	a := s.conectar(id, jose, "")
	if e := a.esperar("estado"); e["rol"] != "dueno" || len(e["paginas"].([]any)) != 0 {
		t.Fatal(e)
	}
	a.enviar(J{"t": "ops", "n": 1, "ops": []J{pagina, trazo("b", 2), trazo("a", 1)}})
	if a.esperar("ok")["n"].(float64) != 1 {
		t.Fatal("ack")
	}

	s.pedir("PATCH", "/api/pizarras/"+id, jose, J{"enlace": "ver"})
	s.conectar(id, "", "otra-clave").esperar("fuera")
	inv := s.conectar(id, "", clave)
	e := inv.esperar("estado")
	if e["rol"] != "ver" || items(e)[0].(J)["id"] != "a" || len(e["gente"].([]any)) != 1 {
		t.Fatal(e)
	}
	if q := a.esperar("entra")["quien"].(J); q["nombre"] != "Ana" || q["cuenta"] != false {
		t.Fatal(q)
	}
	// Quien solo mira no puede cambiar nada: recibe el estado de vuelta.
	inv.enviar(J{"t": "ops", "n": 1, "ops": []J{{"o": "x", "p": "p1", "i": "a"}}})
	if e := inv.esperar("estado"); len(items(e)) != 2 {
		t.Fatal("quien solo ve pudo borrar")
	}

	// El dueño abre la edición y el cambio llega en el acto.
	s.pedir("PATCH", "/api/pizarras/"+id, jose, J{"enlace": "editar"})
	if r := inv.esperar("rol"); r["rol"] != "editar" {
		t.Fatal(r)
	}
	inv.enviar(J{"t": "ops", "n": 2, "ops": []J{trazo("c", 3)}})
	if o := a.esperar("ops")["ops"].([]any)[0].(J); o["i"] != "c" {
		t.Fatal(o)
	}
	inv.enviar(J{"t": "cur", "p": "p1", "x": 5, "y": 6})
	if c := a.esperar("cur"); c["x"].(float64) != 5 || c["k"] == nil {
		t.Fatal(c)
	}
	// Imágenes de otros sitios, tipos raros y quedarse sin páginas: no.
	inv.enviar(J{"t": "ops", "n": 3, "ops": []J{{"o": "i", "p": "p1", "i": "m", "z": 9, "d": J{"t": "image", "src": "https://malo.example/x.png"}}, {"o": "i", "p": "p1", "i": "n", "z": 9, "d": J{"t": "script"}}, {"o": "q", "p": "p1"}}})
	if e := inv.esperar("estado"); len(items(e)) != 3 {
		t.Fatal(e)
	}

	// Los comentarios viajan como un elemento más.
	inv.enviar(J{"t": "ops", "n": 4, "ops": []J{{"o": "i", "p": "p1", "i": "nota1", "z": 1, "d": J{"t": "nota", "x": 5, "y": 5, "s": "¿Por qué?", "n": "Ana"}}}})
	if o := a.esperar("ops")["ops"].([]any)[0].(J); o["d"].(J)["s"] != "¿Por qué?" {
		t.Fatal(o)
	}
	inv.enviar(J{"t": "ops", "n": 5, "ops": []J{{"o": "x", "p": "p1", "i": "nota1"}}})
	inv.esperar("ok")

	// Ana entra con el enlace y le queda en «Compartidas conmigo».
	s.conectar(id, ana, clave).esperar("estado")
	if _, j := s.pedir("GET", "/api/pizarras", ana, nil); len(j["compartidas"].([]any)) != 1 || j["compartidas"].([]any)[0].(J)["autor"] != "JOSE" {
		t.Fatal(j)
	}

	// Reinicio del servidor: todo sigue ahí.
	s.app.Guardar()
	s2 := nuevo(t, dir, nil)
	if e := s2.conectar(id, jose, "").esperar("estado"); len(items(e)) != 3 {
		t.Fatal("no se guardó", e)
	}

	// Enlace nuevo: el anterior saca a los invitados y desaparece de las listas.
	s.pedir("PATCH", "/api/pizarras/"+id, jose, J{"renovar": true})
	inv.esperar("fuera")
	if _, j := s.pedir("GET", "/api/pizarras", ana, nil); len(j["compartidas"].([]any)) != 0 {
		t.Fatal(j)
	}
	s.pedir("DELETE", "/api/pizarras/"+id, jose, nil)
	a.esperar("borrada")
}

func TestImagenes(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	jose := s.cuenta("jose")
	_, p := s.pedir("POST", "/api/pizarras", jose, J{})
	png := append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 600<<10)...)
	h := sha256.Sum256(png)
	ruta := "/api/pizarras/" + p["id"].(string) + "/archivos/" + hex.EncodeToString(h[:])
	if c, _ := s.pedir("PUT", ruta, "", png); c != 404 {
		t.Fatal("subió sin permiso", c)
	}
	if c, j := s.pedir("PUT", ruta, jose, png); c != 201 {
		t.Fatal(c, j)
	}
	if c, _ := s.pedir("GET", ruta, "", nil, "X-Clave", p["clave"].(string)); c != 404 {
		t.Fatal("pizarra privada con imagen pública", c)
	}
	s.pedir("PATCH", "/api/pizarras/"+p["id"].(string), jose, J{"enlace": "ver"})
	if c, _ := s.pedir("GET", ruta, "", nil, "X-Clave", p["clave"].(string)); c != 200 {
		t.Fatal(c)
	}
	html := []byte("<html><script>alert(1)</script>")
	h = sha256.Sum256(html)
	if c, _ := s.pedir("PUT", "/api/pizarras/"+p["id"].(string)+"/archivos/"+hex.EncodeToString(h[:]), jose, html); c != 400 {
		t.Fatal("aceptó algo que no es imagen", c)
	}
	png[len(png)-1] = 1
	h = sha256.Sum256(png)
	if c, _ := s.pedir("PUT", "/api/pizarras/"+p["id"].(string)+"/archivos/"+hex.EncodeToString(h[:]), jose, png); c != 507 {
		t.Fatal("pasó el límite de espacio", c)
	}
}

func TestCopiarYMiniatura(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	ana, beto := s.cuenta("ana"), s.cuenta("beto")
	_, p := s.pedir("POST", "/api/pizarras", ana, J{"nombre": "Clase"})
	id, clave := p["id"].(string), p["clave"].(string)
	c := s.conectar(id, ana, "")
	c.esperar("estado")
	c.enviar(J{"t": "ops", "n": 1, "ops": []J{{"o": "p", "p": "pag1", "z": 1, "bg": "grid", "board": "white"}, {"o": "i", "p": "pag1", "i": "e1", "z": 1, "d": J{"t": "text", "s": "hola"}}}})
	c.esperar("ok")

	jpg := append([]byte("\xff\xd8\xff\xe0"), make([]byte, 200)...)
	mini := "/api/pizarras/" + id + "/mini"
	if c, _ := s.pedir("PUT", mini, beto, jpg); c != 404 {
		t.Fatal("otra cuenta cambió la miniatura", c)
	}
	if c, _ := s.pedir("PUT", mini, ana, []byte("<script>")); c != 400 {
		t.Fatal("aceptó algo que no es imagen", c)
	}
	if c, _ := s.pedir("PUT", mini, ana, append(jpg, make([]byte, maxMini)...)); c != 400 {
		t.Fatal("aceptó una miniatura enorme", c)
	}
	if c, _ := s.pedir("PUT", mini, ana, jpg); c != 200 {
		t.Fatal(c)
	}
	if c, _ := s.pedir("GET", mini, beto, nil, "X-Clave", clave); c != 404 {
		t.Fatal("miniatura privada a la vista", c)
	}

	if c, _ := s.pedir("GET", "/api/pizarras/"+id+"/doc", beto, nil, "X-Clave", clave); c != 404 {
		t.Fatal("contenido privado a la vista", c)
	}
	if c, d := s.pedir("GET", "/api/pizarras/"+id+"/doc", ana, nil); c != 200 || len(d["paginas"].([]any)) != 1 {
		t.Fatal("el contenido no incluye lo recién escrito", c, d)
	}

	if c, _ := s.pedir("POST", "/api/pizarras/"+id+"/copiar", beto, nil, "X-Clave", clave); c != 404 {
		t.Fatal("copió una pizarra privada", c)
	}
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "ver"})
	if c, _ := s.pedir("PUT", mini, "", jpg, "X-Clave", clave); c != 404 {
		t.Fatal("quien solo mira cambió la miniatura", c)
	}
	cod, k := s.pedir("POST", "/api/pizarras/"+id+"/copiar", beto, nil, "X-Clave", clave)
	if cod != 201 || k["nombre"] != "Clase (copia)" || k["enlace"] != "" || k["clave"] == clave || k["mini"].(float64) == 0 {
		t.Fatal(cod, k)
	}
	if c, _ := s.pedir("GET", "/api/pizarras/"+k["id"].(string)+"/mini", beto, nil); c != 200 {
		t.Fatal(c)
	}
	e := s.conectar(k["id"].(string), beto, "").esperar("estado")
	b, _ := json.Marshal(e["paginas"])
	if !strings.Contains(string(b), "hola") {
		t.Fatal("la copia salió vacía", string(b))
	}
}

func TestExternos(t *testing.T) {
	key, _ := rsa.GenerateKey(rand.Reader, 2048)
	otra, _ := rsa.GenerateKey(rand.Reader, 2048)
	falso := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b64 := base64.RawURLEncoding.EncodeToString
		switch r.URL.Path {
		case "/certs":
			writeJSON(w, 200, J{"keys": []J{{"kid": "k1", "kty": "RSA", "n": b64(key.N.Bytes()), "e": b64(big.NewInt(int64(key.E)).Bytes())}}})
		case "/token":
			if r.FormValue("client_secret") != "sec" || r.FormValue("code") != "cod" {
				w.WriteHeader(400)
				return
			}
			writeJSON(w, 200, J{"access_token": "at"})
		case "/yo":
			writeJSON(w, 200, J{"id": "77", "name": "Jose F"})
		case "/yo-github":
			if r.Header.Get("Authorization") != "Bearer at" {
				w.WriteHeader(401)
				return
			}
			writeJSON(w, 200, J{"id": 88, "login": "joseg", "name": nil})
		}
	}))
	defer falso.Close()
	googleClaves, facebookYo, githubYo = falso.URL+"/certs", falso.URL+"/yo", falso.URL+"/yo-github"
	s := nuevo(t, t.TempDir(), map[string]Proveedor{
		"google":   {ID: "google", Nombre: "Google", Cliente: "cli", Modo: "id_token"},
		"facebook": {ID: "facebook", Nombre: "Facebook", Cliente: "fb", Secreto: "sec", Modo: "code", Token: falso.URL + "/token"},
		"github":   {ID: "github", Nombre: "GitHub", Cliente: "gh", Secreto: "sec", Modo: "code", Token: falso.URL + "/token"},
	})
	if _, j := s.pedir("GET", "/api/config", "", nil); strings.Contains(fmt.Sprint(j), "sec") && strings.Contains(fmt.Sprint(j), "secreto") {
		t.Fatal("se publica el secreto", j)
	}
	n := 0
	firmar := func(k *rsa.PrivateKey, m J) string {
		n++
		base := J{"iss": "https://accounts.google.com", "aud": "cli", "sub": "g1", "exp": time.Now().Add(time.Hour).Unix(), "nonce": "N", "name": "Jose G", "jti": n}
		for a, b := range m {
			base[a] = b
		}
		b, _ := json.Marshal(base)
		x := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"RS256","kid":"k1"}`)) + "." + base64.RawURLEncoding.EncodeToString(b)
		h := sha256.Sum256([]byte(x))
		f, _ := rsa.SignPKCS1v15(rand.Reader, k, crypto.SHA256, h[:])
		return x + "." + base64.RawURLEncoding.EncodeToString(f)
	}
	google := func(tok string) (int, J) {
		return s.pedir("POST", "/api/auth/externo", "", J{"proveedor": "google", "id_token": tok, "nonce": "N"})
	}
	bueno := firmar(key, nil)
	c, j := google(bueno)
	if c != 200 || j["yo"].(J)["nombre"] != "Jose G" {
		t.Fatal(c, j)
	}
	yo, sesion := j["yo"].(J)["id"], j["token"].(string)
	if c, _ := google(bueno); c != 401 {
		t.Fatal("aceptó dos veces el mismo id_token")
	}
	if c, j := google(firmar(key, nil)); c != 200 || j["yo"].(J)["id"] != yo {
		t.Fatal("creó otra cuenta", c, j)
	}
	for nombre, m := range map[string]J{"otra app": {"aud": "x"}, "vencido": {"exp": 1}, "nonce": {"nonce": "Z"}, "emisor": {"iss": "https://malo"}} {
		if c, _ := google(firmar(key, m)); c != 401 {
			t.Fatal("aceptó un id_token malo:", nombre)
		}
	}
	if c, _ := google(firmar(otra, nil)); c != 401 {
		t.Fatal("aceptó una firma falsa")
	}

	fb := J{"proveedor": "facebook", "code": "cod", "redirect": origen + "/mi-pizarra/"}
	// Conectar Facebook a la misma cuenta y entrar luego con él.
	if c, j := s.pedir("POST", "/api/auth/externo", sesion, fb); c != 200 || len(j["yo"].(J)["identidades"].([]any)) != 2 {
		t.Fatal(c, j)
	}
	if c, j := s.pedir("POST", "/api/auth/externo", "", fb); c != 200 || j["yo"].(J)["id"] != yo {
		t.Fatal(c, j)
	}
	if c, j := s.pedir("POST", "/api/auth/externo", "", J{"proveedor": "github", "code": "cod", "redirect": origen + "/mi-pizarra/"}); c != 200 || j["yo"].(J)["nombre"] != "joseg" || j["yo"].(J)["id"] == yo {
		t.Fatal("entrar con GitHub", c, j)
	}
	fb["redirect"] = "https://malo.example/"
	if c, _ := s.pedir("POST", "/api/auth/externo", "", fb); c != 401 {
		t.Fatal("aceptó otra dirección de retorno", c)
	}
	s.pedir("DELETE", "/api/yo/identidades/facebook", sesion, nil)
	if c, _ := s.pedir("DELETE", "/api/yo/identidades/google", sesion, nil); c != 400 {
		t.Fatal("se quedó sin forma de entrar", c)
	}
	if c, _ := s.pedir("POST", "/api/yo/borrar", sesion, J{"confirmar": true}); c != 200 {
		t.Fatal(c)
	}
	if c, _ := s.pedir("GET", "/api/yo", sesion, nil); c != 401 {
		t.Fatal(c)
	}
}

// Una pizarra con miles de trazos: entrar, guardar y leer deben dar exactamente lo mismo, también con varias personas a la vez.
func TestPizarraGrande(t *testing.T) {
	dir := t.TempDir()
	s := nuevo(t, dir, nil)
	ana := s.cuenta("ana")
	_, p := s.pedir("POST", "/api/pizarras", ana, J{})
	id := p["id"].(string)
	c := s.conectar(id, ana, "")
	c.esperar("estado")
	c.enviar(J{"t": "ops", "n": 1, "ops": []J{{"o": "p", "p": "pag1", "z": 1.5, "bg": "grid", "board": "white"}}})
	c.esperar("ok")
	for k := 0; k < 8; k++ {
		ops := []J{}
		for i := 0; i < 250; i++ {
			ops = append(ops, J{"o": "i", "p": "pag1", "i": fmt.Sprintf("e%d", k*250+i), "z": float64(k*250+i) + 0.25, "d": J{"t": "text", "s": "ñ <b> \" \\ 😀 " + strings.Repeat("x", 40), "x": i, "y": k, "size": 20}})
		}
		c.enviar(J{"t": "ops", "n": k + 2, "ops": ops})
	}
	for k := 0; k < 8; k++ {
		c.esperar("ok")
	}
	var wg sync.WaitGroup
	for i := 0; i < 6; i++ { // entrar mientras se guarda
		wg.Add(2)
		go func() { defer wg.Done(); s.app.Guardar() }()
		go func() {
			defer wg.Done()
			s.app.salas.GuardarYa(id)
		}()
	}
	e := s.conectar(id, ana, "").esperar("estado")
	wg.Wait()
	l := e["paginas"].([]any)[0].(J)["items"].([]any)
	if len(l) != 2000 || l[1999].(J)["id"] != "e1999" || l[1999].(J)["z"] != 1999.25 || !strings.HasPrefix(l[7].(J)["d"].(J)["s"].(string), "ñ <b> \" \\ 😀") {
		t.Fatal("no llegó igual", len(l), l[7])
	}
	s.app.Guardar()
	otro := nuevo(t, dir, nil)
	e2 := otro.conectar(id, ana, "").esperar("estado")
	if fmt.Sprint(e2["paginas"]) != fmt.Sprint(e["paginas"]) {
		t.Fatal("al reiniciar no quedó igual")
	}
	// Nadie puede hacerse pasar por otro en los mensajes que solo se reenvían.
	d := s.conectar(id, ana, "")
	d.esperar("estado")
	c.enviar(J{"t": "cur", "k": 99, "p": "pag1", "x": 1, "y": 1})
	c.enviar(J{"t": "cur", "p": "pag1", "x": 2, "y": 2})
	if m := d.esperar("cur"); m["x"] != 2.0 || m["k"] != 1.0 {
		t.Fatal("cursor", m)
	}
}

func BenchmarkEntrar(b *testing.B) {
	s := &Sala{paginas: map[string]*Pagina{}, cons: map[*Con]bool{}}
	s.aplicar(Op{O: "p", P: "p", BG: "grid", Board: "white"})
	d := json.RawMessage(`{"t":"stroke","pts":[` + strings.Repeat("[123.4,567.8,0.5],", 45) + `[1,2,0.5]]}`)
	for i := range 5000 {
		s.aplicar(Op{O: "i", P: "p", I: fmt.Sprint("e", i), Z: float64(i), D: d})
	}
	c := &Con{}
	for b.Loop() {
		s.texto = nil
		s.estado(c)
	}
}
