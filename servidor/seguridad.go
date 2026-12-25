package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode"
)

func nowMs() int64 { return time.Now().UnixMilli() }

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func jsonErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func leer(w http.ResponseWriter, r *http.Request, v any) bool {
	err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(v)
	if err != nil && !errors.Is(err, io.EOF) {
		jsonErr(w, 400, "Solicitud inválida.")
		return false
	}
	return true
}

func randomToken(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func sha256hex(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}

func igual(a, b string) bool { return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }

// limpiar quita caracteres de control y recorta.
func limpiar(s string, n int) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return -1
		}
		return r
	}, s)
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		s = strings.TrimSpace(string(r[:n]))
	}
	return s
}

/* ---------- contraseñas: PBKDF2-SHA256 ---------- */

var pbkdfIter = 600_000 // recomendación de OWASP

func hashClave(clave string) string {
	salt := make([]byte, 16)
	rand.Read(salt)
	key, _ := pbkdf2.Key(sha256.New, clave, salt, pbkdfIter, 32)
	return fmt.Sprintf("pbkdf2-sha256$%d$%s$%s", pbkdfIter, base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key))
}

func claveOK(clave, guardada string) bool {
	p := strings.Split(guardada, "$")
	if len(p) != 4 || p[0] != "pbkdf2-sha256" {
		return false
	}
	iter, err := strconv.Atoi(p[1])
	salt, e1 := base64.RawStdEncoding.DecodeString(p[2])
	want, e2 := base64.RawStdEncoding.DecodeString(p[3])
	if err != nil || e1 != nil || e2 != nil || iter < 1000 {
		return false
	}
	got, err := pbkdf2.Key(sha256.New, clave, salt, iter, len(want))
	return err == nil && subtle.ConstantTimeCompare(got, want) == 1
}

// Se compara con esta cuando el usuario no existe, para que la respuesta tarde lo mismo.
var claveFalsa = sync.OnceValue(func() string { return hashClave(randomToken(8)) })

func problemaClave(c string) string {
	if len([]rune(c)) < 8 {
		return "La contraseña debe tener al menos 8 caracteres."
	}
	if len(c) > 200 {
		return "La contraseña es demasiado larga."
	}
	if !strings.ContainsFunc(c, unicode.IsLetter) || !strings.ContainsFunc(c, unicode.IsDigit) {
		return "Usa letras y números en la contraseña."
	}
	return ""
}

/* ---------- límites de intentos ---------- */

type cubo struct {
	n     int
	reset time.Time
}

type Limiter struct {
	mu sync.Mutex
	m  map[string]*cubo
}

func NewLimiter() *Limiter { return &Limiter{m: map[string]*cubo{}} }

func (l *Limiter) cubo(k string, d time.Duration) *cubo {
	now := time.Now()
	if len(l.m) > 5000 {
		for k, b := range l.m {
			if now.After(b.reset) {
				delete(l.m, k)
			}
		}
	}
	b := l.m[k]
	if b == nil || now.After(b.reset) {
		b = &cubo{reset: now.Add(d)}
		l.m[k] = b
	}
	return b
}

func (l *Limiter) Lleno(k string, max int, d time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.cubo(k, d).n >= max
}

// Sumar cuenta un intento y dice si todavía estaba dentro del límite.
func (l *Limiter) Sumar(k string, max int, d time.Duration) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	b := l.cubo(k, d)
	b.n++
	return b.n <= max
}

func (l *Limiter) Limpiar(k string) { l.mu.Lock(); delete(l.m, k); l.mu.Unlock() }

/* ---------- peticiones ---------- */

func (a *App) ip(r *http.Request) string {
	if a.cfg.TrustProxy {
		for _, h := range []string{"CF-Connecting-IP", "X-Forwarded-For"} {
			if v := strings.TrimSpace(strings.Split(r.Header.Get(h), ",")[0]); v != "" && len(v) <= 64 {
				return v
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// La sesión solo viaja en Authorization (no hay cookies), así que otra página no puede usarla.
func (a *App) cabeceras(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Add("Vary", "Origin")
		if o := r.Header.Get("Origin"); o != "" && slices.Contains(a.cfg.AllowedOrigins, o) {
			h.Set("Access-Control-Allow-Origin", o)
			h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Clave")
			h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE")
			h.Set("Access-Control-Max-Age", "600")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
