---
title: "El planificador d'agrupació: hostd planifica el graf de plugins com un sistema operatiu"
summary: El planificador posa cada plugin on rendeix millor, observa què passa i el mou quan el concert canvia. Un canal és un rack i un rack és una cadena; les cadenes s'empaqueten en workers amb límits durs i preferències toves; la replanificació segueix esdeveniments, mai un temporitzador; un plugin en marxa es mou fent abans de trencar, amb una fosa creuada. Els dos servidors d'àudio, JACK2 i PipeWire, fan servir el mateix disseny amb els seus propis models de cost.
measured: El disseny de l'agrupació de plugin-hostd, octubre del 2026, refet el 8 de desembre del 2026 després de les files d'instruments de la Raspberry Pi 5 (fluidsynth 11,8 % encadenat contra 2,4 % agrupat, Pianoteq 75,6 contra 29,2). Estat - decidit pel propietari el 8 de desembre del 2026, per construir en llesques; la divisió entre seguretat i rendiment es va decidir el 30 de novembre del 2026 (germans, després empaquetar i observar, després migració, després el vocabulari del concert, després el termini); les paraules noves van marcades, cadascuna un nom que el propietari ha de decidir. L'agrupació està desactivada per defecte fins que el banc de proves publiqui una millora en una Raspberry Pi 5 i en un ordinador de taula.
topic: host
order: 50
---

## El problema

plugin-hostd pot fer córrer molts plugins en un sol procés i això estalvia CPU i memòria. Però una cadena és tot o res:
un controlador declara els membres d'un canal com una sola cadena i un sol membre que no pot compartir procés (sense
veredicte de qualificació o amb el veredicte `isolated`) fa que tot el canal corri amb un procés per plugin. Tampoc no
s'aprèn res del que un plugin ha fet a la màquina.

El primer planificador tenia un segon defecte, trobat amb el banc de proves agrupat. La seva entrada eren "els membres en
l'ordre del senyal" i la seva única regla de càrrega una suma escalar contra `group_cost_max`. Totes dues coses suposen que
cada membre pren la sortida de l'anterior. Per als inserts d'un canal això és cert per construcció. Per als membres que
corren un al costat de l'altre (instruments en canals, una capa, una branca paral·lela) és fals i el dimoni feia
aleshores el que un planificador no ha de fer mai: serialitzava feina que el temps d'execució hauria fet córrer en
paral·lel. Una cadena és UN sol client JACK i un sol fil, de manera que el seu cost per període és la SUMA dels membres;
un grup és un client per membre, de manera que JACK2 els desperta junts i el cost per període és el MÀXIM. Mesurat en una
Raspberry Pi 5 (8 instruments, 256 fotogrames): fluidsynth 11,8 % encadenat contra 2,4 % agrupat, Pianoteq 75,6 contra
29,2, setBfree 18,7 contra 4,4, Surge 32,3 contra 5,2, ZynAddSubFX 17,6 contra 1,8. Amb `auto`, el límit del 60 %
repartia aleshores del sisè al vuitè membre de ZynAddSubFX en tres processos (256 MB) sense respondre mai `pool`: `auto`
només coneixia dues paraules, `own` i `chain`.

**El model.** Un planificador és un programador de tasques com el d'un sistema operatiu i decideix el mateix tipus de
coses: col·loca una tasca de pressa quan arriba, observa com es comporta i la mou quan hi ha un lloc millor. hostd analitza
el graf i fa els canvis i els plans a partir de la seva configuració, tret que una persona hagi fixat una col·locació a
mà. Cada període d'àudio és un termini. El graf de plugins és un DAG de flux de dades síncron: un bloc per port i per
període, freqüències fixes, de manera que existeix un horari estàtic i cada aresta porta exactament un bloc. Cada node
té un cost mesurat en aquesta classe d'amfitrió (el `coreFractionP95` del registre de qualificació a una freqüència i un
quàntum, el `cpu_p95_solo` de l'historial). La màquina són P nuclis d'àudio (el dimoni ja els compta; 3 en una Pi 5). Les
empremtes són restriccions d'afinitat i d'aïllament: `isolated` és un node que no pot compartir cap procés. **JACK2 és el
despatxador**: a cada període el seu gestor de graf desperta cada client les entrades del qual ja són llestes, en
paral·lel pels nuclis que ofereix el nucli del sistema, en l'ordre dels enllaços. plugin-hostd no ho reimplementa. Només
decideix la PARTICIÓ: quins nodes comparteixen un client (un fil, els membres del qual corren en sèrie a la memòria) i
quins clients comparteixen un procés (un worker: un domini de fallada, una càrrega de cada binari). Tallar una aresta de
JACK costa un salt, uns 5 microsegons de despertar en fred i un fil; agrupar una aresta paral·lela costa tot el temps del
node agrupat al camí crític. La latència no creix per salt dins d'un graf JACK (un període d'extrem a extrem, sigui quin
sigui el tall); els salts només se sumen quan una col·locació abasta diversos amfitrions (planificació sensible al temps
AVB/TSN), cosa que queda fora d'abast aquí i es diu perquè ningú llegeixi un tall com a latència afegida.

El planificador respon una pregunta diferent de la d'una cadena. Una cadena és l'afirmació del controlador: aquests corren
junts, en aquest ordre. Un pla és la resposta del dimoni a: donats aquests, en aquest ordre, quins poden córrer junts. Acaba
en les crides `chain` i `add` que el dimoni ja té; no afegeix cap manera nova de fer córrer un plugin.

## El planificador

Una funció pura de plugin-hostd: les mateixes entrades donen el mateix pla, byte a byte i mentre decideix no llegeix cap
rellotge ni cap fitxer.

**Entrades**: els membres en l'ordre del senyal (instància, uri, format); per a cadascun, la seva empremta (fitxers,
disposició, veredicte o cap), el seu cost (`coreFractionP95` a la freqüència i el quàntum en marxa) i la latència del
registre de qualificació si n'hi ha, el seu historial en aquesta classe d'amfitrió i la seva aresta: si pren la sortida del
membre anterior o és una font o un *germà* que no pren la sortida de cap membre del rack. Els paràmetres són
`require_pins`, `pin_mode` i la capacitat de cadena de l'amfitrió; la regla de càrrega llegeix el nombre de nuclis
d'àudio i el termini (més avall) en lloc de `group_cost_max`.

**D'on ve l'aresta: mai d'un literal al dimoni i mai d'un paràmetre.** Una aresta es llegeix de l'execució, no es
configura (la regla del propietari: derivar de l'execució i de la mesura abans d'afegir configuració). En dos passos, un
per llesca:

1. A `add`, el descriptor d'escaneig és la conjectura provisional. Un membre les característiques del qual contenen
   `instrument` o els ports del qual no tenen cap entrada d'àudio amb el rol `main`, és una font i no pren res del membre
   anterior. Les paraules són les del domini propi dels descriptors, llegides de l'arxiu de descriptors, mai comparades amb
   una cadena escrita al dimoni. Això no necessita cap canvi de gramàtica: les cinc files d'instruments del banc de proves
   i els conjunts de Zynthian són fonts.
2. Quan els plugins ja corren, el dimoni llegeix el graf JACK en viu: les connexions entre clients i la crida de retorn de
   l'ordre del graf. Torna a decidir quan els enllaços canvien. Quin plugin alimenta quin és el que diuen els enllaços,
   de manera que `add` no porta cap paraula per anomenar-ho: un paràmetre que una persona hauria de mantenir cert, quan
   el graf en marxa ja ho sap. Moure un plugin en marxa té un cost, com migrar una tasca en un sistema operatiu, de manera
   que el dimoni només migra en un moment segur (el membre és inactiu o s'està restaurant, mai a mig callback) o quan el
   guany és gran.

Un membre la petició del qual és la `chain` d'una persona la conserva: un mode que una persona anomena guanya un conflicte
de rendiment (la decisió del propietari sobre seguretat i rendiment) i una capa (instruments després del cap d'una cadena,
el seu MIDI, sortides sumades) és exactament una cadena de germans que una persona ha demanat. `auto` no en fa mai cap.

**Sortida**: una llista de segments en l'ordre del senyal. Un segment és una tirada màxima de membres consecutius units
per arestes que les regles de sota deixen compartir o un membre sol. Un segment de dos o més es declara com una cadena en
un worker. Un segment d'un sol membre, l'únic motiu del qual és `sibling` (*nom per decidir pel propietari*) o no tenir
veí i l'empremta del qual deixa compartir, va al grup del rack, `pool:rack<rack>`: un client JACK per membre en UN sol
worker, de manera que JACK2 els fa córrer un al costat de l'altre i el binari es carrega una sola vegada (fluidsynth x8
agrupat va mesurar 271 MB contra 1347 MB `own`). Un segment d'un de sol per una raó de seguretat (`verdict-isolated`,
`no-verdict`, `format-world`, `refused`) corre `own`, com abans. Cada membre que queda sol rep un codi de motiu.

Els segments són tirades de membres consecutius perquè una cadena és una sola crida en l'ordre declarat i un membre que
queda fora al mig ha de conservar el seu lloc en el camí del senyal. Així, `A B C D E` amb `C` no apte esdevé
`[A B] [C] [D E]`.

Això és agrupament lineal (Sarkar) restringit a arestes d'una entrada i una sortida: de manera equivalent, un tall mínim on
cada salt de JACK és una aresta de pes un salt i cada aresta paral·lela té el pes del cost del node agrupat al camí crític,
de manera que el tall cau sempre en arestes paral·leles i mai dins d'un camí en sèrie. Les formes generals (el zeroing de
l'aresta més pesada de DSC, Kernighan-Lin, la partició multinivell per a enviaments i cadenes laterals) no calen mentre un
rack sigui una llista amb fonts a dins; es nomenen perquè ningú rederivi la família.

```figure
segments
```

**Regles, en aquest ordre; la primera que coincideix amb un membre en decideix.**

| motiu | quan | el membre |
|---|---|---|
| `refused` | veredicte de l'empremta `refused` | no s'afegeix (-516) |
| `no-pin` | sense empremta, `pin_mode strict` | no s'afegeix (-508) |
| `no-verdict` | una empremta sense veredicte (una empremta apresa) | corre sol |
| `verdict-isolated` | veredicte `isolated` | corre sol |
| `format-world` | el seu format només fa empremtes en un món propi i no es pot construir el món unió de la cadena | corre sol |
| `history-crashed` | l'historial el marca com a fallat | corre sol |
| `history-xruns` | l'historial el marca com a causant de xruns quan està agrupat | corre sol |
| `cost-over` | el seu cost tot sol passa de `group_cost_max` (retirat per la llesca del termini) | corre sol |
| `sibling` | la seva aresta és "no pren la sortida de cap membre del rack": una font o un membre que el graf en viu mostra sense enllaç amb l'anterior (*nom per decidir pel propietari*) | no s'uneix mai al segment obert; en comença un de propi, col·locat a `pool:rack<rack>` amb `auto` |
| `format-mixed` | el seu programa no és el del segment obert i tots dos no fan córrer cadenes en un sol client | comença un segment nou |
| `group-full` | el segment obert ja té `group_max` membres | comença un segment nou |
| `group-cost` | el seu cost fa passar el segment obert de `group_cost_max` (retirat per la llesca del termini) | comença un segment nou |
| `deadline-over` | admetre'l fa passar la durada total prevista del termini (*nom per decidir pel propietari*; llesca del termini) | refusat amb `auto`, col·locat i avisat amb el mode d'una persona |

Fins que arribi la llesca del termini, `cost-over` i `group-cost` es mantenen, però un `sibling` no se suma mai a un segment
en què no és: els 8 membres de ZynAddSubFX són 8 clients agrupats, sense `cost-over` ni repartiment.

**Invariant, la propietat que mantenen les proves.** Dos membres comparteixen un segment només si un camí d'arestes en
sèrie els uneix sense deixar cap membre fora al mig. Dos germans, membres sense cap camí entre ells, no són mai en un
mateix segment, siguin quines siguin les seves empremtes, costos o classes. Un pla fet només de membres en sèrie és, byte a
byte, el pla que feia el primer planificador.

Un membre amb el qual no coincideix cap regla s'afegeix al segment obert. Un plugin sense historial es jutja només per la
seva empremta i el seu cost: no tenir historial és neutral, si no, un plugin no se'n podria guanyar mai cap. `group_cost_max`
és una fracció d'un nucli; un segment és una sola crida, de manera que els costos dels membres se sumen. Un membre de cost
desconegut compta com la mediana dels costos coneguts del segment (zero si no se'n coneix cap) i els motius diuen
`cost-assumed`.

Un membre que queda sol només perquè era al costat d'un de no apte pot compartir un grup de workers amb membres així
d'altres cadenes. Un grup estalvia memòria resident, no despertars: cada membre continua sent un client JACK. Dues cadenes
no comparteixen mai un worker de cadena.

```figure
pool
```

## El rack és un canal

Un rack és un canal: una cadena en sèrie, un client JACK, un fil. Un canal d'instrument és un instrument i després els
seus efectes; un canal d'àudio és una entrada i després els seus efectes; un canal d'FX és un retorn auxiliar, la suma dels
enviaments que l'alimenten seguida dels seus efectes, de manera que corre després dels seus alimentadors; un bus és una
unió. El mateix instrument pot córrer en diversos canals, cadascun amb el seu propi rack. Entre racks el graf és paral·lel
excepte a les unions, de manera que el camí crític és el canal més lent, després el seu retorn d'FX i després el màster.
El servidor d'àudio és el despatxador; hostd no fixa mai un nucli ni ordena cap despertar.

## Empaquetar: límits durs, preferències toves

Un worker és un procés que conté diversos clients. Quins en comparteixen un és un problema d'empaquetament i no canvia mai
el que calcula un client. Els límits durs, en ordre:

1. **Una col·locació manual queda fixada.** Un `own`, `chain` o `pool:<name>` explícit d'una persona, de la política d'un
   controlador o del `placement=` d'un rack no es mou mai i el planificador empaqueta al voltant. `auto` és l'única paraula
   que el planificador pot moure.
2. Una empremta d'aïllament (un veredicte `isolated`, una quarantena) rep un worker propi.
3. Un grup amb nom es manté als seus propis workers i al seu límit.
4. Un format per worker, el termini per worker i la RAM lliure en el moment de l'`add`.
5. **El radi de l'estrall, derivat per concert.** Un plugin amb una fallada o una quarantena registrada per a aquesta classe
   d'amfitrió i aquest servidor rep un worker propi. Cada altra cadena s'empaqueta fins a un sostre declarat al contracte
   (recomanat 8 cadenes per worker), de manera que una fallada refà un grup de canals i mai el concert.

Les preferències toves: les cadenes amb el mateix conjunt de tipus de plugin s'empaqueten juntes i les cadenes que
comparteixen un binari s'empaqueten juntes, ponderades pel que la memòria proporcional mesurada del tipus diu que
estalvia. El pes és gran per als instruments basats en mostres (Pianoteq, fluidsynth i sfizz carreguen un sol joc de
mostres) i gairebé nul per als efectes petits, les pàgines de codi dels quals el sistema ja comparteix: un omx-strip en 128
canals són 128 clients en almenys 16 workers, mai un sol worker.

## Esdeveniments, no temporitzadors

El planificador llegeix el que hostd ja sent: afegiments i eliminacions, xruns, morts de worker, les línies d'enllaç del
controlador i les crides de retorn de connexió de port i d'ordre del graf del servidor d'àudio. Una finestra de mesura es
tanca en el tic de supervisió que ja existeix. El planificador és una funció pura d'aquestes entrades i corre només amb
esdeveniments: un canvi d'enllaç, un afegiment o una eliminació, un xrun atribuït a un worker, un cost mesurat que
s'allunya de la seva predicció, una infracció de termini o de RAM, una fallada o una quarantena, el cost d'un tipus que es
fa conegut. No té cap temporitzador. La seva resposta és una diferència contra la col·locació en marxa i una col·locació
fixada no hi és mai.

## Moure un plugin en marxa: fer abans de trencar

Un moviment només s'aplica quan el guany previst supera un llindar declarat, després d'un temps de refredament declarat,
d'un en un, perquè un moviment fa córrer breument una segona còpia del plugin. La seqüència:

1. Desar l'estat de l'única instància just abans del moviment.
2. Crear la instància nova al worker de destinació mentre la vella continua corrent.
3. Restaurar-ne l'estat i els paràmetres i connectar-ne només les entrades: corre calenta al costat de la vella, amb les
   sortides sense enllaçar.
4. **Fosa creuada al host**: una rampa de guany segura per a temps real esvaeix la sortida vella i fa aparèixer la nova
   mentre totes dues estan connectades a la mateixa destinació, de manera que la suma del propi servidor és la fosa
   creuada. Després la vella es desconnecta i s'elimina.
5. Una fallada en qualsevol pas deixa la instància vella corrent. Un plugin l'estat del qual no es pot desar no es mou
   (`no-move:state`, *nom per decidir pel propietari*) i es queda.

El número públic de la instància no canvia mai. La seqüència només fa servir connectar, desconnectar i la rampa del host,
de manera que és la mateixa en tots dos servidors. Un plugin que falla mentre es mou queda en quarantena en un worker propi.

## El vocabulari del concert

El planificador aprèn quins tipus de plugin fa servir el concert: els tipus dels racks en viu més l'historial d'aquesta
classe d'amfitrió i servidor amb almenys dues finestres. D'això en deriva quatre coses. Costos exactes per tipus a la
freqüència en marxa. Workers homogenis (les cadenes amb el mateix conjunt de tipus s'empaqueten juntes). Un worker de
reserva preescalfat per format i conjunt de tipus en ús, amb els binaris del vocabulari carregats i res instanciat, de
manera que un afegiment habitual no engega ni carrega res; la reserva compta contra la RAM lliure i és la primera a
deixar-se sota pressió. I els casos atípics: una cadena amb un tipus fora del vocabulari o amb menys de dues finestres,
corre sola (`measure-first`, *nom per decidir pel propietari*) fins que es mesura i aleshores hi migra. Res no es refusa
per ser rar.

## Dos servidors, un sol disseny

La consola fa córrer els seus workers de plugins a PipeWire, amb el rellotge de la consola; Zynthian i els bancs de proves
fan servir JACK2. El planificador, l'empaquetador, la cadena, la fosa creuada, la seqüència de migració i el vocabulari no
anomenen cap servidor. Els dos es diferencien en el cost: el registre d'historial i les xifres de l'arxiu de qualificació
porten el servidor (nom i versió) al costat de la classe d'amfitrió i la freqüència i el quàntum, de manera que un concert
en PipeWire no es valora mai amb finestres de JACK2. El que el disseny suposa d'un servidor (clients separats corren en
paral·lel; un canvi d'enllaç té efecte a la frontera d'un quàntum; les crides de connexió es disparen sense retard) es
mesura a cada servidor abans que la consola hi confiï. Allà on un servidor serialitza clients, el model es degrada a
només cadenes i ho diu. El banc de proves fa cada fila a tots dos servidors, amb el servidor a la fila; una fila que
existeix en un sol servidor queda marcada, mai generalitzada.

## El termini: es complirà el període

Una cadena de membres en sèrie continua sumant en un sol fil i vuit clients agrupats continuen compartint P nuclis, de
manera que el planificador ha de dir si el període es complirà abans que JACK digui que no s'ha complert. L'última llesca
afegeix una durada total del camí crític, a l'estil HEFT, només com a PREDICCIÓ; JACK2 conserva el despatx.

- Les tasques són els clients que fa la partició: la durada d'un segment és la suma dels costos dels seus membres; la
  durada d'un membre agrupat o `own` és el seu propi cost. Els costos es mesuren a la freqüència i el quàntum EN MARXA, tal
  com els informa el servidor JACK del primer worker en viu, no una freqüència i un quàntum escrits en un paràmetre.
- El camí crític és el camí més llarg de durades de tasques. La durada total no pot ser menor que max(camí crític, total /
  P); la predicció és un horari de llista per rang ascendent en P nuclis (HEFT), barat amb 62 membres.
- Admissió: un membre s'admet quan la durada total prevista és com a molt `deadline_max` del període (una xifra de la
  durada total, *nom per decidir pel propietari*: `makespan_percent`). `deadline_max` és el 60 % del període en els nuclis
  d'àudio en viu. És una declaració del contracte, no un paràmetre que editi una persona i substitueix `group_cost_max`.
  Per sobre, `auto` REFUSA l'afegiment amb el codi de resposta `reply.plugin-hostd.deadline-over` (*nom per decidir pel
  propietari*) i la fracció prevista; el mode anomenat d'una persona es col·loca i els motius porten
  `deadline-over:<fraction>`. Això és la divisió del propietari entre seguretat i rendiment aplicada al termini. Una
  cadena en sèrie el camí crític de la qual tot sol passa del termini no la pot arreglar cap partició i ho diu; partir una
  cadena serveix per al nombre de membres i la capacitat de l'amfitrió, mai per a la càrrega.
- Admissió de RAM: el pressupost és el `MemAvailable` en viu (o el límit del cgroup quan és menor) en el moment de
  l'afegiment, no una xifra desada. Una sola funció d'admissió respon totes dues coses, de manera que un membre es refusa
  una vegada, amb un sol motiu.
- Un membre de cost desconegut es mesura en afegir-lo: s'admet provisionalment al cost assumit del segment
  (`cost-assumed`), el dimoni demana el seu cost a la sonda a la freqüència i el quàntum en marxa i quan la xifra arriba el
  rack es torna a decidir. Una xifra que aleshores no passa l'admissió mou el membre a `own` i diu `deadline-over`; res no
  es refusa després del fet.
- El que JACK2 ja fa, de manera que el dimoni no ho fa: despertar els clients llestos en paral·lel, ordenar-los pels
  enllaços, mesurar la càrrega de DSP, comptar xruns. El dimoni no fixa cap client a un nucli, no ordena els despertars i
  no torna a córrer l'horari a cada període. Prediu, admet i fa la partició.

## Els verbs

El pla es fa al dimoni, perquè el motor de Zynthian (un controlador en Python) i la consola d'OpenMixer arribin a la mateixa
resposta sense haver de portar les regles.

- `plan <chain> <instance> ...` aplica el pla: els segments esdevenen cadenes i els membres sols corren sols. La resposta
  dona els segments com `i,i,i;i;i,i`. Una cadena que es torna a planificar conserva els workers en marxa dels segments que
  no han canviat. Una font entre les instàncies és un `sibling` i va al grup del pla, no a `own`.
- `plan_get <chain>` llegeix l'últim pla i el motiu de cada membre que ha quedat sol; un esdeveniment `plan_reason` porta
  el mateix quan un pla canvia.
- `plan_clear <chain>` dona a cada membre un worker propi i oblida el pla.

El worker de cada segment queda fixat al nucli d'àudio menys carregat pel paràmetre `placement`; `plan` i `plan_get` diuen
el nucli de cada membre.

`add ... place=auto` en un rack respon el mateix pla: els seus motius guanyen `sibling` i, amb la llesca del termini,
`deadline-over:<fraction>`. `estimate` conserva `cpu_percent` (la suma en sèrie, el que costaria una cadena) i guanya
`makespan_percent`, la durada total prevista en els nuclis d'aquest amfitrió; el seu veredicte llegeix aquesta xifra contra
el termini.

`grouping` és un paràmetre, `off` o `on`, mentre el banc de proves de sota ho decideix. Amb `off`, `plan` respon el pla
sense aplicar-lo, amb el motiu `grouping-off`. Quan guanyi, aplicar el pla és el comportament i el paràmetre se'n va.

## Els paràmetres que se'n van

Cadascun se substitueix per alguna cosa que el sistema en marxa ja sap i se'n va a la llesca que el substitueix. Un
paràmetre retirat es refusa de seguida: cap versió el llegeix i avisa. Una versió que porti una configuració que n'anomeni
un no passa la seva comprovació.

| paràmetre | substituït per | llesca |
|---|---|---|
| `group_cost_max`, `group_rate`, `group_quantum` | el termini en els nuclis en viu, a la freqüència i el quàntum en marxa | termini |
| `ram_budget_mb` | el `MemAvailable` en viu o el límit del cgroup | termini |
| `pool_max`, `group_max` | decideixen el termini, la RAM en viu i el sostre declarat de cadenes per worker; la capacitat de cadena ve de l'amfitrió | termini |
| `grouping` | aplicar el pla esdevé el comportament quan el banc de proves mostri que guanya | germans |
| `host_class`, els ajustos `audio_cores`, `placement=none` | el que el dimoni ja dedueix | germans |
| `add_timeout_ms` | el temps d'instanciació mesurat | termini |

Els temps interns (temps d'espera de preparació i d'rpc, retrocés, tempesta, sospita, punt de control, formació de
cadena, repòs, finestres d'historial) esdevenen declaracions del contracte, no paràmetres. Es queda la política real:
`pin_mode`, `require_pins`, `ask_unknown`, `bind_address`, camins i ports. Un nombre de paràmetres de cara a l'usuari que
només disminueix és el llindar de control; un de nou necessita una línia que digui per què no es pot derivar.

## Les llesques

1. **Germans.** L'aresta del descriptor, la regla `sibling`, `pool:rack<rack>` amb `auto`, la paraula `sibling` declarada,
   `grouping` retirat. Prova: proves unitàries en grafs petits (sèrie, paral·lel, diamant, un instrument i després
   efectes), una prova de propietat sobre membres aleatoris amb un braç de sabotatge i el banc de proves agrupat en les
   cinc files d'instruments.
2. **Observar i planificar.** hostd escolta les crides de retorn de connexió i d'ordre del graf del servidor d'àudio, la
   finestra d'historial registra freqüència, quàntum i servidor i el planificador respon una diferència que només es
   registra; un pla s'aplica als plugins que encara no corren.
3. **Aplicar als afegiments nous.** Diverses cadenes per worker, el radi de l'estrall i el seu sostre, la preferència de
   binari ponderada per la memòria mesurada; la consola i Zynthian envien el rack amb cada afegiment.
4. **Migració i el bucle d'esdeveniments.** Fer abans de trencar amb la fosa creuada del host. Prova: un canal en marxa
   mogut entre workers sota càrrega amb zero xruns, sense forat ni salt a la captura fora de la fosa acotada i l'estat
   desat abans i després idèntic, en tots dos servidors.
5. **El vocabulari.** Costos per tipus, workers homogenis, la reserva preescalfada, els casos atípics.
6. **El termini.** La durada total, l'admissió, `deadline_max` com a declaració, la xifra de RAM en viu, la mesura en
   afegir, `makespan_percent`, les paraules i el codi `deadline-over` i els paràmetres retirats de dalt.

El banc de proves modela la cosa real: vuit canals com a vuit racks, el mateix instrument en diversos, dos retorns d'FX
alimentats per enviaments dels vuit i un concert de vocabulari de 16 a 24 canals d'un sol strip més una reverberació i un
retard. Les files imprimeixen el servidor, el percentatge de DSP, la memòria resident i proporcional, els workers, els
clients, els despertars per bloc i els xruns.

La porta del banc de proves per a la primera llesca: en cada fila d'instruments, `plan` no és pitjor que el millor de
`chain` i `pool` en percentatge de DSP, dins de la tolerància declarada del banc de proves i s'espera igual a les files
de `pool` (2,4, 29,2, 4,4, 5,2 i 1,8 %) i les files de cadena i de pla de `fx-gx3` no canvien.

## L'historial

El que ha fet cada plugin en aquesta màquina, guardat per plugin, per binari i per classe d'amfitrió: la clau és l'uri, el
SHA-256 del primer fitxer amb empremta i la classe d'amfitrió (arquitectura, franja de nuclis, franja de rellotge). Un
plugin canviat comença un registre nou.

| clau | significat |
|---|---|
| `first`, `last` | la primera i l'última finestra, segons UTC |
| `windows_solo`, `windows_grouped` | finestres en un worker propi o en un worker de dos o més |
| `cpu_p95_solo`, `cpu_max_solo` | percentatge d'un nucli en una finestra, només finestres en solitari |
| `pss_mb_solo` | la memòria proporcional del worker, MiB, la finestra en solitari més gran |
| `xrun_windows_solo`, `xrun_windows_grouped` | finestres en què JACK ha comptat almenys un xrun |
| `crashes_solo`, `crashes_grouped` | morts de worker atribuïdes al plugin |
| `restarts_grouped` | morts de worker mentre n'era membre i no n'era el culpable |
| `quarantines` | vegades que ha quedat en quarantena |
| `last_crash`, `last_crash_grouped` | segons UTC |

La CPU per plugin només es guarda de les finestres en solitari: el temps del worker d'un grup no es pot repartir
honestament entre els seus membres. Una finestra dura 60 segons; una finestra en què el plugin ha estat en marxa menys de
la meitat no compta.

El fitxer és `$XDG_STATE_HOME/plugin-hostd/history` (si no, `~/.local/state/plugin-hostd/history`), amb permisos 0600,
escrit en un fitxer temporal i reanomenat. Només l'escriu el dimoni, des del seu tic de repòs i quan el supervisor atribueix
una mort. El planificador en llegeix un resum: `crashed` quan hi ha una fallada en els últims 30 dies, `raises-xruns` quan,
després d'almenys 30 finestres agrupat, la proporció de finestres agrupades amb xruns supera en 0,05 la proporció en
solitari.

L'historial és local. Conté URI, resums i comptadors: ni àudio, ni camins, ni noms d'usuari, de sessió o de preset. El
dimoni no l'envia enlloc i `history_clear` l'esborra.

**Els xruns.** JACK comunica un xrun a un client, no a un plugin i el dimoni no té cap client JACK. El worker sí que en
té, de manera que comunica `xruns <count>` pel seu port de retorn i el dimoni compta els xruns d'una finestra a tots els
membres d'aquell worker. Una finestra amb xruns d'un grup és una sospita sobre cada membre, no una prova contra un de sol:
per això el planificador compara la proporció agrupada d'un plugin amb la seva pròpia proporció en solitari en lloc de
llegir-ne un recompte absolut.

## Com ho fa servir la qualificació

`plugin-qualify adjust --history <file>` escriu un segon veredicte al costat del mesurat, per a la classe d'amfitrió de
l'historial, amb el seu motiu. El veredicte mesurat no canvia mai.

| canvi | quan | motiu |
|---|---|---|
| d'`in-process` a `isolated` | ha fallat o causa xruns agrupat, en aquesta classe | `history.crashed`, `history.xruns-grouped` |
| d'`isolated` a `refused` | tres o més fallades en solitari en 30 dies | `history.crashed-alone` |
| d'`isolated` a `in-process` | el veredicte el decidia només el cost, sis hores en solitari sense cap fallada ni reinici i el cost dins del pressupost del perfil | `history.steady` |

Una promoció no aixeca mai un veredicte decidit per la seguretat en temps real, per una funció que falta, per una fallada a
la sonda o per un `unknown`: són mesures del plugin, no d'aquesta màquina. Un veredicte `refused` no es promou mai.
L'historial només pot fer el planificador més prudent que l'empremta, mai menys.

## A Zynthian

El motor de Zynthian envia `plan` amb els membres d'un canal en lloc de `chain` quan el dimoni ho ofereix. Un sol plugin que
no pot compartir ja no desagrupa el canal, el motor mostra el motiu d'un plugin que ha quedat sol al costat del seu
veredicte al menú de plugins i un dimoni reiniciat fa el mateix pla a partir de les mateixes entrades.

## El banc de proves que decideix el valor per defecte

Els escenaris de cadenes contra processos del banc de proves `omx-bench/1`, en una Raspberry Pi 5 i en un ordinador de
taula, en quatre modes amb els mateixos plugins: `individual` (un procés per plugin), `chain` (tot el canal com una sola
cadena), `plan` (a través del planificador, amb almenys un plugin per canal que no pot compartir) i `pool`. Cada escenari
també corre amb una càrrega fixa: processos ocupats fixats als nuclis de l'amfitrió més un ús de memòria fix.

`grouping` s'activa per defecte només quan, a totes dues màquines, amb 8 i 16 plugins i a cada freqüència i quàntum
llistats, amb cada fila repetida almenys tres vegades:

1. sense càrrega, `plan` té menys processos que `individual` i no més memòria, CPU ni xruns;
2. amb càrrega, `plan` no té més xruns que `individual` i en té menys en el conjunt de la matriu;
3. `plan` no té més xruns que `chain` on una cadena és possible i es recupera d'un worker mort no més lentament que
   `chain` més enllà de la dispersió mesurada.

Si les xifres perden, l'agrupació es queda desactivada i les xifres es publiquen igualment.

## Modes de fallada

- **Un membre falla**: el culpable assenyalat queda en quarantena i passa a un worker propi, la fallada entra a
  l'historial i el pla següent el deixa sol (`history-crashed`). Una mort que no assenyala cap culpable separa els
  membres; el pla es torna a fer després de deu minuts de funcionament estable.
- **Xruns en un grup**: quan la proporció supera el marge, el pla següent deixa sols els membres més costosos. Un pla mai no
  canvia tot sol a mig cicle; un moviment és una migració de fer abans de trencar, d'un en un, després del seu
  refredament.
- **Un historial il·legible** no es llegeix ni es desa i el planificador treballa només amb empremtes i costos
  (`history-unavailable`).
- **Un worker que no comunica xruns** deixa les finestres de xruns a zero i res no es marca `raises-xruns`.
- **Un pla que el dimoni no pot fer** deixa els membres com estaven i respon el codi del refús, amb el motiu
  `plan-refused:<code>`.
