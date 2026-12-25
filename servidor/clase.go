package main

import (
	"encoding/json"
	"strconv"
	"time"
)

/*
Modo clase. Mientras la pizarra está abierta, el dueño puede llevar a todos a lo que está viendo, decidir quién
escribe y poner un temporizador. No se guarda en el disco: termina cuando la pizarra queda vacía, y los permisos
especiales también si el dueño lleva un rato fuera.

	clase {guiar?, soloYo?, a?+puede?, seg?}  solo el dueño
	mano  {arriba}                            quien solo mira pide escribir
*/

type Clase struct {
	soloYo   bool
	puede    map[string]bool // permiso especial de una persona: escribir (true) o solo ver (false)
	guia     int64           // a quién ven todos (0 = nadie)
	fin, dur int64           // temporizador, en ms (0 = no hay)
	sinDueno time.Time
}

const (
	esperaDueno = 10 * time.Minute
	maxReloj    = 24 * 3600
)

// quien identifica a la persona aunque se le corte la conexión.
func (c *Con) quien() string {
	switch {
	case c.UID != 0:
		return "u" + strconv.FormatInt(c.UID, 10)
	case c.Quien != "":
		return "q" + c.Quien
	}
	return "k" + strconv.FormatInt(c.K, 10)
}

// rolDe junta lo que permite el enlace con lo que decidió el dueño para esta clase. Con s.mu tomado.
func (s *Sala) rolDe(c *Con) string {
	if c.Base == rolDueno {
		return rolDueno
	}
	if v, ok := s.clase.puede[c.quien()]; ok {
		if v {
			return rolEditar
		}
		return rolVer
	}
	if s.clase.soloYo {
		return rolVer
	}
	return c.Base
}

// ponerRoles avisa a quienes les cambió el permiso, y a los demás. Con s.mu tomado.
func (s *Sala) ponerRoles(nombre string) {
	for c := range s.cons {
		r := s.rolDe(c)
		if r == c.Rol {
			continue
		}
		c.Rol = r
		if r != rolVer {
			c.Mano = false
		}
		b, _ := json.Marshal(map[string]any{"t": "rol", "rol": r, "nombre": nombre})
		c.mandar(b)
		s.difundir(map[string]any{"t": "quien", "quien": persona(c)}, c)
	}
}

func (s *Sala) verClase() map[string]any {
	return map[string]any{"soloYo": s.clase.soloYo, "guia": s.clase.guia, "fin": s.clase.fin, "dur": s.clase.dur, "ahora": nowMs()}
}

func (s *Sala) avisarClase() { s.difundir(map[string]any{"t": "clase", "clase": s.verClase()}, nil) }

func (s *Sala) dirigir(c *Con, m mensaje, nombre string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.cons[c] || c.Rol != rolDueno {
		return
	}
	k := &s.clase
	if m.Guiar != nil {
		if *m.Guiar {
			k.guia = c.K
		} else {
			k.guia = 0
		}
	}
	if m.SoloYo != nil {
		k.soloYo, k.puede = *m.SoloYo, nil
	}
	if m.Puede != nil {
		for o := range s.cons {
			if o.K == m.A && o.Base != rolDueno {
				if k.puede == nil {
					k.puede = map[string]bool{}
				}
				k.puede[o.quien()] = *m.Puede
				if o.Mano && !*m.Puede { // la petición quedó respondida
					o.Mano = false
					s.difundir(map[string]any{"t": "quien", "quien": persona(o)}, nil)
				}
			}
		}
	}
	if m.Seg != nil {
		k.dur = min(max(*m.Seg, 0), maxReloj) * 1000
		k.fin = 0
		if k.dur > 0 {
			k.fin = nowMs() + k.dur
		}
	}
	s.ponerRoles(nombre)
	s.avisarClase()
}

func (s *Sala) mano(c *Con, arriba bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.cons[c] || c.Rol != rolVer || c.Mano == arriba {
		return
	}
	c.Mano = arriba
	s.difundir(map[string]any{"t": "quien", "quien": persona(c)}, nil)
}

// revisarClase devuelve los permisos del enlace si el dueño se fue y no volvió.
func (s *Sala) revisarClase(nombre func() string, ahora time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.clase.soloYo && len(s.clase.puede) == 0 {
		return
	}
	for c := range s.cons {
		if c.Rol == rolDueno {
			s.clase.sinDueno = time.Time{}
			return
		}
	}
	if s.clase.sinDueno.IsZero() {
		s.clase.sinDueno = ahora
	} else if ahora.Sub(s.clase.sinDueno) > esperaDueno {
		s.clase.soloYo, s.clase.puede = false, nil
		s.ponerRoles(nombre())
		s.avisarClase()
	}
}
