package main

import (
	"bufio"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

// Config se lee de variables de entorno (las pone «Mis servicios») y de un .env en la carpeta de la app.
type Config struct {
	Host, Port, DataDir string
	PagesURL            string   // dirección de la página; también es la única dirección de retorno de «Entrar con…»
	AllowedOrigins      []string // páginas que pueden usar la API
	TrustProxy          bool
	SessionDays         int
	MaxUsuarioMB        int // imágenes y pizarras de cada cuenta
	MaxTotalMB          int // todo el servicio
	Proveedores         map[string]Proveedor
}

var envLine = regexp.MustCompile(`^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$`)

func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		m := envLine.FindStringSubmatch(sc.Text())
		if m == nil || os.Getenv(m[1]) != "" {
			continue
		}
		os.Setenv(m[1], strings.Trim(m[2], `"'`))
	}
}

func envOr(k, d string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return d
}

func envInt(k string, d int) int {
	if n, err := strconv.Atoi(envOr(k, "")); err == nil && n > 0 {
		return n
	}
	return d
}

func LoadConfig() Config {
	loadDotEnv(".env")
	dir, _ := filepath.Abs(envOr("DATA_DIR", "data"))
	c := Config{
		Host: envOr("HOST", "0.0.0.0"), Port: envOr("SERVER_PORT", envOr("PORT", "3000")), DataDir: dir,
		PagesURL:     envOr("PAGES_URL", "https://lucianomejia.github.io/mi-pizarra/"),
		TrustProxy:   envOr("TRUST_PROXY", "") == "true",
		SessionDays:  envInt("SESSION_DAYS", 90),
		MaxUsuarioMB: envInt("MAX_USUARIO_MB", 200),
		MaxTotalMB:   envInt("MAX_TOTAL_MB", 3000),
		Proveedores:  loadProveedores(),
	}
	for _, o := range strings.FieldsFunc(os.Getenv("ALLOWED_ORIGINS"), func(r rune) bool { return r == ',' || r == ' ' }) {
		o = strings.TrimRight(o, "/")
		if strings.HasPrefix(o, "https://") || strings.HasPrefix(o, "http://localhost") {
			c.AllowedOrigins = append(c.AllowedOrigins, o)
		}
	}
	return c
}
