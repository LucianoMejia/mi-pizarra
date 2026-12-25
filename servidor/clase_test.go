package main

import (
	"testing"
	"time"
)

func TestModoClase(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	ana := s.cuenta("ana")
	_, p := s.pedir("POST", "/api/pizarras", ana, J{"nombre": "Clase"})
	id, clave := p["id"].(string), p["clave"].(string)
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "editar"})
	d := s.conectar(id, ana, "")
	e := d.esperar("estado")
	kd := e["k"].(float64)
	d.enviar(J{"t": "ops", "n": 1, "ops": []J{pagina, trazo("a", 1)}})
	d.esperar("ok")
	invitado := func(q string) (*cli, float64, J) {
		x := s.conectar(id, "", clave, q)
		e := x.esperar("estado")
		return x, e["k"].(float64), e
	}
	b, kb, _ := invitado("beto-123")
	c, _, _ := invitado("caro-123")
	escribe := func(x *cli, n int) bool { // un rechazo devuelve el estado después del ok
		x.enviar(J{"t": "ops", "n": n, "ops": []J{trazo("n", 5)}})
		x.esperar("ok")
		x.enviar(J{"t": "ops", "n": n + 1, "ops": []J{}})
		m := x.esperar("ok", "estado")
		return m["t"] == "ok"
	}
	if !escribe(b, 1) {
		t.Fatal("el enlace deja escribir")
	}
	// Un invitado no dirige.
	b.enviar(J{"t": "clase", "soloYo": true, "guiar": true, "seg": 60})
	if !escribe(c, 1) {
		t.Fatal("un invitado cerró la escritura")
	}

	d.enviar(J{"t": "clase", "soloYo": true})
	if r := b.esperar("rol"); r["rol"] != "ver" || r["nombre"] != "Clase" {
		t.Fatal(r)
	}
	c.esperar("rol")
	if escribe(b, 3) {
		t.Fatal("escribió con la escritura cerrada")
	}
	// Pide la palabra y se la dan solo a esa persona.
	b.enviar(J{"t": "mano", "arriba": true})
	for {
		if q := d.esperar("quien")["quien"].(J); q["mano"] == true {
			if q["k"].(float64) != kb {
				t.Fatal(q)
			}
			break
		}
	}
	d.enviar(J{"t": "clase", "a": kb, "puede": true})
	if r := b.esperar("rol"); r["rol"] != "editar" {
		t.Fatal(r)
	}
	if !escribe(b, 5) || escribe(c, 3) {
		t.Fatal("el permiso era solo para uno")
	}
	// Si se le corta la conexión lo conserva; otro invitado nuevo no lo tiene.
	b.c.CloseNow()
	b, _, e = invitado("beto-123")
	if e["rol"] != "editar" {
		t.Fatal(e["rol"])
	}
	if _, _, e := invitado("otro-123"); e["rol"] != "ver" || e["clase"].(J)["soloYo"] != true {
		t.Fatal(e)
	}
	// El dueño no se puede quitar el permiso a sí mismo.
	d.enviar(J{"t": "clase", "a": kd, "puede": false, "guiar": true, "seg": 300})
	for {
		k := c.esperar("clase")["clase"].(J)
		if k["fin"].(float64) == 0 {
			continue
		}
		if k["guia"].(float64) != kd || k["dur"].(float64) != 300000 || k["fin"].(float64) <= k["ahora"].(float64) {
			t.Fatal(k)
		}
		break
	}
	if !escribe(d, 10) {
		t.Fatal("el dueño quedó sin escribir")
	}
	// Se va el dueño: ya no guía, y al rato vuelven los permisos del enlace.
	d.c.CloseNow()
	for c.esperar("clase")["clase"].(J)["guia"].(float64) != 0 {
	}
	sala := s.app.salas.m[id]
	nombre := func() string { return "Clase" }
	sala.revisarClase(nombre, time.Now())
	sala.revisarClase(nombre, time.Now().Add(5*time.Minute))
	if escribe(c, 20) {
		t.Fatal("se abrió antes de tiempo")
	}
	sala.revisarClase(nombre, time.Now().Add(11*time.Minute))
	if r := c.esperar("rol"); r["rol"] != "editar" {
		t.Fatal(r)
	}
}
