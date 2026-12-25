package main

import (
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func (s *srv) escribir(id, tok string, n int, ops ...J) {
	s.t.Helper()
	c := s.conectar(id, tok, "")
	c.esperar("estado")
	c.enviar(J{"t": "ops", "n": n, "ops": ops})
	c.esperar("ok")
	c.c.CloseNow()
}

func (s *srv) lista(tok, k string) []any {
	s.t.Helper()
	_, j := s.pedir("GET", "/api/pizarras", tok, nil)
	return j[k].([]any)
}

func TestPapelera(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	ana, beto := s.cuenta("ana"), s.cuenta("beto")
	_, p := s.pedir("POST", "/api/pizarras", ana, J{"nombre": "Clase"})
	_, otra := s.pedir("POST", "/api/pizarras", ana, J{"nombre": "Otra"})
	id, clave := p["id"].(string), p["clave"].(string)
	s.escribir(otra["id"].(string), ana, 1, pagina, trazo("z", 1))
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "editar"})
	inv := s.conectar(id, beto, clave)
	inv.esperar("estado")
	inv.enviar(J{"t": "ops", "n": 1, "ops": []J{pagina, trazo("a", 1)}})
	inv.esperar("ok")

	if c, _ := s.pedir("DELETE", "/api/pizarras/"+id, beto, nil); c != 404 {
		t.Fatal("la borró quien no es el dueño", c)
	}
	s.pedir("DELETE", "/api/pizarras/"+id, ana, nil)
	inv.esperar("borrada")
	if len(s.lista(ana, "mias")) != 1 || len(s.lista(beto, "compartidas")) != 0 {
		t.Fatal("sigue en las listas")
	}
	s.conectar(id, ana, "").esperar("fuera")
	s.conectar(id, beto, clave).esperar("fuera")
	if c, _ := s.pedir("GET", "/api/pizarras/"+id+"/doc", "", nil, "X-Clave", clave); c != 404 {
		t.Fatal("el enlace sigue sirviendo", c)
	}
	_, j := s.pedir("GET", "/api/papelera", ana, nil)
	if l := j["pizarras"].([]any); len(l) != 1 || l[0].(J)["nombre"] != "Clase" {
		t.Fatal(j)
	}
	if _, j := s.pedir("GET", "/api/papelera", beto, nil); len(j["pizarras"].([]any)) != 0 {
		t.Fatal("papelera ajena", j)
	}
	if c, _ := s.pedir("POST", "/api/papelera/"+id+"/recuperar", beto, nil); c != 404 {
		t.Fatal("la recuperó otra cuenta", c)
	}
	s.pedir("DELETE", "/api/papelera/"+id, beto, nil)
	s.pedir("DELETE", "/api/papelera", beto, nil)

	// Vuelve con todo, también para quien la tenía compartida.
	if c, _ := s.pedir("POST", "/api/papelera/"+id+"/recuperar", ana, nil); c != 200 {
		t.Fatal(c)
	}
	if e := s.conectar(id, beto, clave).esperar("estado"); len(items(e)) != 1 {
		t.Fatal(e)
	}
	// Vaciar solo toca la papelera, y una pizarra en uso no se borra por ahí.
	s.pedir("DELETE", "/api/papelera/"+id, ana, nil)
	if len(s.lista(ana, "mias")) != 2 {
		t.Fatal("borró una pizarra en uso")
	}
	s.pedir("DELETE", "/api/pizarras/"+id, ana, nil)
	s.pedir("DELETE", "/api/papelera", ana, nil)
	if _, err := os.Stat(s.app.store.dirPizarra(id)); !os.IsNotExist(err) {
		t.Fatal("quedaron archivos", err)
	}
	if e := s.conectar(otra["id"].(string), ana, "").esperar("estado"); len(items(e)) != 1 {
		t.Fatal("tocó otra pizarra", e)
	}

	// A los 30 días se va sola; antes no.
	oid := otra["id"].(string)
	s.pedir("DELETE", "/api/pizarras/"+oid, ana, nil)
	s.app.VaciarViejas()
	if _, ok := s.app.store.Cualquiera(oid); !ok {
		t.Fatal("se borró antes de tiempo")
	}
	s.app.store.EditarPizarra(oid, func(p *Pizarra) { p.Borrada -= 31 * dia })
	s.app.VaciarViejas()
	if _, ok := s.app.store.Cualquiera(oid); ok {
		t.Fatal("no se borró a los 30 días")
	}
	// Una vacía no pasa por la papelera.
	_, v := s.pedir("POST", "/api/pizarras", ana, J{})
	s.pedir("DELETE", "/api/pizarras/"+v["id"].(string), ana, nil)
	if _, j := s.pedir("GET", "/api/papelera", ana, nil); len(j["pizarras"].([]any)) != 0 {
		t.Fatal(j)
	}
	s.app.salas.Borrar("") // no puede llevarse la carpeta de todas
	s.app.salas.Borrar("..")
	if _, err := os.Stat(filepath.Join(s.dir, "pizarras")); err != nil {
		t.Fatal(err)
	}
}

func TestVersiones(t *testing.T) {
	s := nuevo(t, t.TempDir(), nil)
	ana, beto := s.cuenta("ana"), s.cuenta("beto")
	_, p := s.pedir("POST", "/api/pizarras", ana, J{"nombre": "Clase"})
	id, clave := p["id"].(string), p["clave"].(string)
	base := "/api/pizarras/" + id + "/versiones"
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "editar"})
	c := s.conectar(id, beto, clave)
	c.esperar("estado")
	n := 0
	ops := func(l ...J) { n++; c.enviar(J{"t": "ops", "n": n, "ops": l}); c.esperar("ok"); s.app.Guardar() }
	versiones := func() []any {
		_, j := s.pedir("GET", base, ana, nil)
		return j["versiones"].([]any)
	}
	sala := func() *Sala { return s.app.salas.m[id] }

	doce := []J{pagina}
	for i := range 12 {
		doce = append(doce, trazo(fmt.Sprint("t", i), float64(i)))
	}
	ops(doce...)
	ops(trazo("mas", 50))
	if l := versiones(); len(l) != 0 {
		t.Fatal("apartó de más", l)
	}
	// Pasado un rato, el siguiente cambio aparta lo que había.
	sala().ultVersion -= cadaVersion
	ops(trazo("otro", 51))
	if l := versiones(); len(l) != 1 || l[0].(J)["elementos"].(float64) != 13 {
		t.Fatal(l)
	}
	// Un borrado grande aparta sin esperar los 10 minutos.
	sala().ultVersion -= minVersion
	var borrar []J
	for i := range 12 {
		borrar = append(borrar, J{"o": "x", "p": "p1", "i": fmt.Sprint("t", i)})
	}
	ops(borrar...)
	l := versiones()
	if len(l) != 2 || l[0].(J)["elementos"].(float64) != 14 {
		t.Fatal(l)
	}
	v := base + "/" + fmt.Sprintf("%.0f", l[0].(J)["t"])
	if c, _ := s.pedir("GET", base, beto, nil, "X-Clave", clave); c != 404 {
		t.Fatal("un invitado vio las versiones", c)
	}
	for _, r := range [][2]string{{"GET", v}, {"POST", v + "/restaurar"}, {"POST", v + "/copiar"}} {
		if c, _ := s.pedir(r[0], r[1], beto, nil, "X-Clave", clave); c != 404 {
			t.Fatal("un invitado usó una versión", r, c)
		}
	}
	if c, d := s.pedir("GET", v, ana, nil); c != 200 || len(items(d)) != 14 {
		t.Fatal(c, d)
	}
	if c, _ := s.pedir("GET", base+"/..%2f..%2fdoc", ana, nil); c != 404 {
		t.Fatal(c)
	}

	// Recuperar cambia la pizarra de todos en el acto, y lo que había queda como otra versión.
	if c, j := s.pedir("POST", v+"/restaurar", ana, nil); c != 200 {
		t.Fatal(c, j)
	}
	if e := c.esperar("estado"); len(items(e)) != 14 {
		t.Fatal(e)
	}
	if l := versiones(); len(l) != 3 || l[0].(J)["elementos"].(float64) != 2 {
		t.Fatal(l)
	}
	ops(trazo("despues", 60))
	if e := s.conectar(id, ana, "").esperar("estado"); len(items(e)) != 15 {
		t.Fatal(e)
	}

	// Como copia: la original no cambia. Las copias no llevan las versiones.
	cod, k := s.pedir("POST", v+"/copiar", ana, nil)
	if cod != 201 || k["nombre"] != "Clase (copia)" {
		t.Fatal(cod, k)
	}
	if e := s.conectar(k["id"].(string), ana, "").esperar("estado"); len(items(e)) != 14 {
		t.Fatal(e)
	}
	_, k = s.pedir("POST", "/api/pizarras/"+id+"/copiar", beto, nil, "X-Clave", clave)
	if _, j := s.pedir("GET", "/api/pizarras/"+k["id"].(string)+"/versiones", beto, nil); len(j["versiones"].([]any)) != 0 {
		t.Fatal("la copia se llevó las versiones", j)
	}
	if p, _ := s.app.store.Pizarra(id); p.BytesVer == 0 {
		t.Fatal("no cuenta el espacio")
	}
	// Sin gente dentro también se puede.
	c.c.CloseNow()
	s2 := nuevo(t, s.dir, nil)
	s.app.Guardar()
	s2 = nuevo(t, s.dir, nil)
	if c, j := s2.pedir("POST", v+"/restaurar", ana, nil); c != 200 {
		t.Fatal(c, j)
	}
	b, _ := os.ReadFile(s2.app.salas.ruta(id))
	var d J
	if json.Unmarshal(b, &d); len(items(d)) != 14 {
		t.Fatal(string(b))
	}
}

func TestSobran(t *testing.T) {
	now := int64(1_800_000_000_000)
	var l []Version
	for e := int64(0); e < 90*dia; e += 10 * 60_000 {
		l = append(l, Version{T: now - e, Bytes: 1000, archivo: fmt.Sprint(e)})
	}
	fuera := map[string]bool{}
	for _, v := range sobran(l, now) {
		fuera[v.archivo] = true
	}
	if n := len(l) - len(fuera); n > maxVersiones || n < 100 || fuera["0"] {
		t.Fatal(n)
	}
	// Una sola versión enorme no se pierde, aunque pase del tope.
	if f := sobran([]Version{{T: now, Bytes: 100 << 20}}, now); len(f) != 0 {
		t.Fatal(f)
	}
}

func TestCarpetas(t *testing.T) {
	dir := t.TempDir()
	s := nuevo(t, dir, nil)
	ana, beto := s.cuenta("ana"), s.cuenta("beto")
	for _, n := range []string{"Física", "Álgebra"} {
		if c, j := s.pedir("POST", "/api/carpetas", ana, J{"nombre": n}); c != 200 {
			t.Fatal(c, j)
		}
	}
	if c, _ := s.pedir("POST", "/api/carpetas", ana, J{"nombre": "física"}); c != 409 {
		t.Fatal("repetida", c)
	}
	if c, _ := s.pedir("POST", "/api/carpetas", ana, J{"nombre": "  "}); c != 400 {
		t.Fatal(c)
	}
	_, p := s.pedir("POST", "/api/pizarras", ana, J{"carpeta": "Física"})
	id := p["id"].(string)
	if p["carpeta"] != "Física" {
		t.Fatal(p)
	}
	if c, _ := s.pedir("POST", "/api/pizarras", beto, J{"carpeta": "Física"}); c != 404 {
		t.Fatal("carpeta ajena", c)
	}
	if c, _ := s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"carpeta": "Nada"}); c != 404 {
		t.Fatal(c)
	}
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"carpeta": "Álgebra"})
	if c, _ := s.pedir("PATCH", "/api/carpetas", ana, J{"antes": "Álgebra", "nombre": "física"}); c != 409 {
		t.Fatal(c)
	}
	s.pedir("PATCH", "/api/carpetas", ana, J{"antes": "Álgebra", "nombre": "álgebra lineal"})
	s.pedir("PATCH", "/api/pizarras/"+id, ana, J{"enlace": "ver"})
	s.conectar(id, beto, p["clave"].(string)).esperar("estado")
	if _, ok := s.lista(beto, "compartidas")[0].(J)["carpeta"]; ok {
		t.Fatal("se ve la carpeta del dueño")
	}
	s.app.Guardar()
	s2 := nuevo(t, dir, nil)
	if m := s2.lista(ana, "mias")[0].(J); m["carpeta"] != "álgebra lineal" || len(s2.lista(ana, "carpetas")) != 2 {
		t.Fatal(m)
	}
	s2.pedir("DELETE", "/api/carpetas?nombre="+url.QueryEscape("álgebra lineal"), ana, nil)
	if m := s2.lista(ana, "mias")[0].(J); m["carpeta"] != "" || strings.Contains(fmt.Sprint(s2.lista(ana, "carpetas")), "lineal") {
		t.Fatal(m)
	}
}
