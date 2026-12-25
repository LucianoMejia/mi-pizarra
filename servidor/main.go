// Mi Pizarra (servidor): cuentas, pizarras guardadas, enlaces para compartir y trabajo en vivo.
// Corre dentro de «Mis servicios» en /pizarra/; la página sigue en GitHub Pages.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

// Se fijan al compilar con -ldflags "-X main.version=…".
var version, commit, buildDate = "dev", "", ""

type App struct {
	cfg     Config
	store   *Store
	limiter *Limiter
	salas   *Salas
	usados  *Usados
}

func logf(f string, v ...any) { log.Printf(f, v...) }

func NewApp(cfg Config) (*App, error) {
	st, err := OpenStore(cfg.DataDir)
	if err != nil {
		return nil, err
	}
	a := &App{cfg: cfg, store: st, limiter: NewLimiter(), usados: &Usados{m: map[string]time.Time{}}}
	a.salas = &Salas{app: a, m: map[string]*Sala{}}
	return a, nil
}

func (a *App) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /salud", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"ok": true, "version": version, "commit": commit, "fecha": buildDate})
	})
	a.rutasCuenta(mux)
	a.rutasPizarras(mux)
	mux.HandleFunc("GET /ws/{id}", a.ws)
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, a.cfg.PagesURL, http.StatusFound) })
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { jsonErr(w, 404, "No encontrado.") })
	return a.cabeceras(mux)
}

func (a *App) Guardar() {
	a.salas.GuardarTodo()
	if err := a.store.Flush(); err != nil {
		logf("Error guardando: %v", err)
	}
}

func main() {
	ver := flag.Bool("version", false, "muestra la versión")
	flag.Parse()
	if *ver {
		fmt.Println(version, commit, buildDate)
		return
	}
	log.SetFlags(0) // «Mis servicios» ya pone la hora
	cfg := LoadConfig()
	app, err := NewApp(cfg)
	if err != nil {
		logf("No se pudo iniciar: %v", err)
		os.Exit(1)
	}
	srv := &http.Server{Handler: app.Handler(), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 2 * time.Minute, WriteTimeout: 2 * time.Minute, IdleTimeout: 2 * time.Minute, MaxHeaderBytes: 32 << 10}
	ln, err := net.Listen("tcp", net.JoinHostPort(cfg.Host, cfg.Port))
	if err != nil {
		logf("No se pudo abrir el puerto %s: %v", cfg.Port, err)
		os.Exit(1)
	}
	logf("Mi Pizarra %s lista en el puerto %s · entrar con: %s", version, cfg.Port, app.nombresProveedores())
	go func() {
		if err := srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			logf("Error del servidor: %v", err)
			os.Exit(1)
		}
	}()
	go func() {
		for range time.Tick(2 * time.Second) {
			app.Guardar()
		}
	}()
	go func() {
		for app.VaciarViejas(); ; app.VaciarViejas() {
			time.Sleep(time.Hour)
		}
	}()
	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	app.salas.CerrarTodo()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	srv.Shutdown(ctx)
	app.Guardar()
}
