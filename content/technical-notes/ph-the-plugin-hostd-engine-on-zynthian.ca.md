---
title: "PH: plugin-hostd com a motor de Zynthian, per a usuaris i administradors"
summary: PH és un motor opcional de Zynthian que executa connectors LV2 i CLAP en processos treballadors d'un sol dimoni plugin-hostd, manté una fallada dins d'un sol treballador, pot executar una cadena sencera en un sol treballador i construeix els menús a partir del que s'ha mesurat a l'aparell. Aquesta nota és el mapa del capítol; cada part té la seva pàgina a la bifurcació de Zynthian.
measured: Raspberry Pi 5 (4 GB) amb Zynthian i una Mbox 2, 29 de novembre del 2026; plugin-hostd 0.22.4, omx-clap-host 0.36.0, omx-plugins 0.22.5, mod-host 0.10.6, jalv 1.6.9.
topic: zynthian
order: 50
---

## Què és PH

Zynthian executa els efectes LV2 amb jalv (un procés per connector) o amb el mod-host de MOD-UI, tots els connectors
en un sol procés. PH és una tercera via: un sol dimoni plugin-hostd, que parla el protocol de mod-host, executa els
connectors en treballadors. Un treballador és un procés i un client de JACK; executa un connector, un tram sencer en
sèrie d'una cadena o diversos connectors agrupats. Quan un treballador falla, es torna a engegar amb els valors dels
seus connectors mentre la resta continua sonant. Els connectors LV2 i CLAP comparteixen cadenes. jalv continua sent el
motor per defecte de Zynthian; PH és un sol paràmetre, `ZYNTHIAN_PLUGIN_ENGINE=plugin-hostd`
([què és PH](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/what-is-ph.md), [instal·lació](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/install.md)).

## Com es fa servir

- [Un primer rack](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/first-rack.md): afegir un connector de PH, tocar, desar.
- [El rack de guitarra, pas a pas](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/guitar-rack.md): gate, amplificador, caixa, EQ, retard i reverberació en un sol rack.
- [Treballadors i agrupacions](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/workers-and-pools.md): on s'executa cada connector i per què (opcions del processador, Grouping).
- [Triar connectors](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/choosing-plugins.md): adequat, aïllat, inadequat; les estrelles i els engranatges dels menús.
- [Preajustos i instantànies](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/presets-and-snapshots.md): bancs Factory i User, Compare de la A a la D, convertir instantànies antigues.
- [Panells a la pantalla tàctil](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/panels.md): corbes, mesuradors, grups de barres, tacte, l'espectre, els aspectes.
- [Latència i escalfament](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/latency.md), [resolució de problemes i recuperació de fallades](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/troubleshooting.md), [preguntes freqüents](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/faq.md).

## El rack de guitarra, mesurat

Set connectors LV2 de guitarra amb tots els pedals activats, en una Raspberry Pi 5, JACK en una Mbox 2 a 48000 Hz i 128
mostres, tres repeticions:

| Amfitrió | Càrrega DSP % | xruns | processos | memòria (PSS) MB |
|---|---|---|---|---|
| PH, la cadena en un sol treballador | 11,38 | 0 | 2 | 45,7 |
| PH, agrupat | 12,86 | 0 | 2 | 46,0 |
| PH, un treballador per connector | 13,49 | 0 | 8 | 118,7 |
| mod-host | 12,51 | 0 | 1 | 63,2 |
| jalv | 13,08 | 6 | 7 | 193,5 |

El mètode i les execucions anteriors: [mesures](https://github.com/Open-Mixer/zynthian-ui/blob/openmixer/docs/ph/benchmarks.md) i la nota
[plugin-hostd en una Raspberry Pi 5](/technical-notes/plugin-hostd-on-a-raspberry-pi-5).

## On és

El motor i les seves pantalles estan preparats per a Zynthian com una sèrie de peticions d'incorporació, totes
opcionals. Les corbes per a omx-plugins 0.22.5 esperen les properes versions d'omx-clap i plugin-qualify; fins
aleshores el marc d'una corba surt buit. La llei dels mesuradors ve de la biblioteca de vista de mesuradors d'omx-dsp,
`libomxdsp-view0`.
