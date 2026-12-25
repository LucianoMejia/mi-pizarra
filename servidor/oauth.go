package main

import (
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

/*
«Entrar con…». La persona va al proveedor y vuelve siempre a la página (GitHub Pages), cuya dirección no
cambia aunque cambie la del túnel. La página manda aquí lo que recibió:

	Google      un id_token firmado: se comprueba con las claves públicas de Google (no hace falta secreto).
	los demás   un código de un solo uso, que se cambia por la identidad con el secreto de la app.
*/

type Proveedor struct {
	ID, Nombre, Cliente, Secreto string
	Autorizar, Token, Scope      string
	Modo                         string // "id_token" o "code"
}

var (
	googleClaves   = "https://www.googleapis.com/oauth2/v3/certs"
	facebookYo     = "https://graph.facebook.com/v26.0/me?fields=id,name,email"
	githubYo       = "https://api.github.com/user"
	ordenProveedor = []string{"google", "facebook", "microsoft", "github"}
	clienteHTTP    = &http.Client{Timeout: 15 * time.Second}
)

func loadProveedores() map[string]Proveedor {
	todos := []Proveedor{
		{ID: "google", Nombre: "Google", Cliente: envOr("GOOGLE_CLIENT_ID", ""), Modo: "id_token",
			Autorizar: "https://accounts.google.com/o/oauth2/v2/auth", Scope: "openid email profile"},
		{ID: "facebook", Nombre: "Facebook", Cliente: envOr("FACEBOOK_APP_ID", ""), Secreto: envOr("FACEBOOK_APP_SECRET", ""), Modo: "code",
			Autorizar: "https://www.facebook.com/v26.0/dialog/oauth", Token: "https://graph.facebook.com/v26.0/oauth/access_token", Scope: "public_profile"},
		{ID: "microsoft", Nombre: "Microsoft", Cliente: envOr("MICROSOFT_CLIENT_ID", ""), Secreto: envOr("MICROSOFT_CLIENT_SECRET", ""), Modo: "code",
			Autorizar: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", Token: "https://login.microsoftonline.com/common/oauth2/v2.0/token", Scope: "openid email profile"},
		{ID: "github", Nombre: "GitHub", Cliente: envOr("GITHUB_CLIENT_ID", ""), Secreto: envOr("GITHUB_CLIENT_SECRET", ""), Modo: "code",
			Autorizar: "https://github.com/login/oauth/authorize", Token: "https://github.com/login/oauth/access_token", Scope: "read:user"},
	}
	m := map[string]Proveedor{}
	for _, p := range todos {
		if p.Cliente != "" && (p.Modo == "id_token" || p.Secreto != "") {
			m[p.ID] = p
		}
	}
	return m
}

func (a *App) nombresProveedores() string {
	out := []string{"usuario y contraseña"}
	for _, id := range ordenProveedor {
		if p, ok := a.cfg.Proveedores[id]; ok {
			out = append(out, p.Nombre)
		}
	}
	return strings.Join(out, ", ")
}

// Usados evita que un id_token se use dos veces.
type Usados struct {
	mu sync.Mutex
	m  map[string]time.Time
}

func (u *Usados) Usar(k string, hasta time.Time) bool {
	u.mu.Lock()
	defer u.mu.Unlock()
	now := time.Now()
	for x, t := range u.m {
		if now.After(t) {
			delete(u.m, x)
		}
	}
	if _, ya := u.m[k]; ya {
		return false
	}
	u.m[k] = hasta
	return true
}

type perfil struct {
	Identidad
	Nombre string
}

type pedidoExterno struct {
	Proveedor string `json:"proveedor"`
	Redirect  string `json:"redirect"`
	IDToken   string `json:"id_token"`
	Nonce     string `json:"nonce"`
	Code      string `json:"code"`
	Verifier  string `json:"verifier"`
}

type claims struct {
	Iss    string `json:"iss"`
	Aud    string `json:"aud"`
	Sub    string `json:"sub"`
	Exp    int64  `json:"exp"`
	Nonce  string `json:"nonce"`
	Email  string `json:"email"`
	Nombre string `json:"name"`
}

func (a *App) identificar(ctx context.Context, q pedidoExterno) (perfil, error) {
	p, ok := a.cfg.Proveedores[q.Proveedor]
	if !ok {
		return perfil{}, errors.New("proveedor sin configurar")
	}
	if p.Modo == "id_token" {
		c, err := verificarGoogle(ctx, q.IDToken, p.Cliente, q.Nonce)
		if err != nil {
			return perfil{}, err
		}
		if !a.usados.Usar(sha256hex(q.IDToken), time.Unix(c.Exp, 0).Add(2*time.Minute)) {
			return perfil{}, errors.New("id_token repetido")
		}
		return perfil{Identidad{"google", c.Sub, c.Email}, c.Nombre}, nil
	}
	if q.Redirect != a.cfg.PagesURL || q.Code == "" {
		return perfil{}, errors.New("retorno no permitido")
	}
	f := url.Values{"client_id": {p.Cliente}, "client_secret": {p.Secreto}, "code": {q.Code}, "redirect_uri": {q.Redirect}, "grant_type": {"authorization_code"}}
	if q.Verifier != "" {
		f.Set("code_verifier", q.Verifier)
	}
	var t struct {
		Access  string `json:"access_token"`
		IDToken string `json:"id_token"`
	}
	req, _ := http.NewRequestWithContext(ctx, "POST", p.Token, strings.NewReader(f.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	if err := pedirJSON(req, &t); err != nil {
		return perfil{}, err
	}
	switch p.ID {
	case "microsoft":
		// Llega directo de Microsoft por TLS en respuesta a nuestro secreto: no hace falta comprobar la firma.
		var c claims
		if err := parteJWT(t.IDToken, 1, &c); err != nil || c.Sub == "" || c.Aud != p.Cliente || c.Exp < time.Now().Unix() || c.Nonce != q.Nonce {
			return perfil{}, errors.New("respuesta de Microsoft inválida")
		}
		return perfil{Identidad{"microsoft", c.Sub, c.Email}, c.Nombre}, nil
	case "facebook":
		var u struct{ ID, Name, Email string }
		if err := pedirYo(ctx, facebookYo, t.Access, &u); err != nil || u.ID == "" {
			return perfil{}, fmt.Errorf("Facebook no dio el perfil: %v", err)
		}
		return perfil{Identidad{"facebook", u.ID, u.Email}, u.Name}, nil
	case "github":
		var u struct {
			ID          int64
			Login, Name string
		}
		if err := pedirYo(ctx, githubYo, t.Access, &u); err != nil || u.ID == 0 {
			return perfil{}, fmt.Errorf("GitHub no dio el perfil: %v", err)
		}
		if u.Name == "" {
			u.Name = u.Login
		}
		return perfil{Identidad{"github", fmt.Sprint(u.ID), "@" + u.Login}, u.Name}, nil
	}
	return perfil{}, errors.New("proveedor desconocido")
}

func pedirYo(ctx context.Context, u, token string, v any) error {
	if token == "" {
		return errors.New("sin access_token")
	}
	req, _ := http.NewRequestWithContext(ctx, "GET", u, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	return pedirJSON(req, v)
}

func pedirJSON(req *http.Request, v any) error {
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "mi-pizarra")
	res, err := clienteHTTP.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) { // la dirección no va al registro
			err = ue.Err
		}
		return err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode != 200 {
		return fmt.Errorf("%s respondió %s", req.URL.Host, res.Status)
	}
	return json.Unmarshal(b, v)
}

func parteJWT(tok string, i int, v any) error {
	p := strings.Split(tok, ".")
	if len(p) != 3 {
		return errors.New("no es un JWT")
	}
	b, err := base64.RawURLEncoding.DecodeString(p[i])
	if err != nil {
		return err
	}
	return json.Unmarshal(b, v)
}

/* ---------- claves públicas de Google ---------- */

var jwks struct {
	sync.Mutex
	m    map[string]*rsa.PublicKey
	cada time.Time
}

func claveGoogle(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	jwks.Lock()
	defer jwks.Unlock()
	edad := time.Since(jwks.cada)
	if k := jwks.m[kid]; k != nil && edad < 6*time.Hour {
		return k, nil
	}
	if jwks.m != nil && edad < 30*time.Second {
		return nil, errors.New("clave de Google desconocida")
	}
	var r struct {
		Keys []struct{ Kid, Kty, N, E string }
	}
	req, _ := http.NewRequestWithContext(ctx, "GET", googleClaves, nil)
	if err := pedirJSON(req, &r); err != nil {
		return nil, err
	}
	m := map[string]*rsa.PublicKey{}
	for _, k := range r.Keys {
		n, e1 := base64.RawURLEncoding.DecodeString(k.N)
		e, e2 := base64.RawURLEncoding.DecodeString(k.E)
		if k.Kty == "RSA" && e1 == nil && e2 == nil {
			m[k.Kid] = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: int(new(big.Int).SetBytes(e).Int64())}
		}
	}
	jwks.m, jwks.cada = m, time.Now()
	if k := m[kid]; k != nil {
		return k, nil
	}
	return nil, errors.New("clave de Google desconocida")
}

func verificarGoogle(ctx context.Context, tok, cliente, nonce string) (claims, error) {
	var h struct{ Alg, Kid string }
	var c claims
	if err := parteJWT(tok, 0, &h); err != nil || h.Alg != "RS256" {
		return c, errors.New("id_token inválido")
	}
	k, err := claveGoogle(ctx, h.Kid)
	if err != nil {
		return c, err
	}
	i := strings.LastIndex(tok, ".")
	firma, err := base64.RawURLEncoding.DecodeString(tok[i+1:])
	if err != nil {
		return c, errors.New("firma inválida")
	}
	sum := sha256.Sum256([]byte(tok[:i]))
	if err := rsa.VerifyPKCS1v15(k, crypto.SHA256, sum[:], firma); err != nil {
		return c, errors.New("firma inválida")
	}
	if err := parteJWT(tok, 1, &c); err != nil {
		return c, err
	}
	switch {
	case c.Iss != "https://accounts.google.com" && c.Iss != "accounts.google.com":
		return c, errors.New("emisor inválido")
	case c.Aud != cliente:
		return c, errors.New("el id_token es de otra app")
	case c.Exp < time.Now().Unix():
		return c, errors.New("id_token vencido")
	case nonce == "" || !igual(c.Nonce, nonce):
		return c, errors.New("nonce inválido")
	case c.Sub == "":
		return c, errors.New("sin identidad")
	}
	return c, nil
}
