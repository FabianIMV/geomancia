# Método de lectura

Cómo decide la app un veredicto, de qué fuente sale cada regla y dónde los autores no
están de acuerdo. El código que lo aplica es [`motor.js`](../motor.js): si cambias una regla
allí, cámbiala también aquí.

El veredicto lo calcula el código. El modelo de lenguaje recibe el resultado ya decidido y
solo lo explica con relación a la pregunta.

## Fuentes

| Sigla | Fuente | Para qué se usa |
|---|---|---|
| **A** | H. C. Agrippa, [*Of Geomancy*](https://www.princeton.edu/~ezb/geomancy/agrippa.html), trad. R. Turner, 1655 | Qué indica cada figura en cada casa |
| **G1** | J. M. Greer, [*Medieval Methods of Geomancy*, parte 1](https://hermetic.com/caduceus/articles/2/2/medieval-methods-of-geomancy) | Calidad de las figuras, Juez con sus Testigos |
| **G2** | J. M. Greer, [*Medieval Methods of Geomancy*, parte 2](https://hermetic.com/caduceus/articles/2/3/medieval-methods-of-geomancy) | Perfección, aspectos, figuras estables y móviles, objeto perdido, Reconciliador |
| **W** | [Geomantic figures](https://en.wikipedia.org/wiki/Geomantic_figures), Wikipedia | Excepciones por tema, planetas y elementos |
| **DA** | S. Block, *The Digital Ambler*: [perfección y calidad](https://digitalambler.com/2013/01/22/de-geomanteia-affirmation-and-fortunateness-be-careful-what-you-wish-for/), [aspectos](https://digitalambler.com/2017/02/16/on-aspects-in-geomantic-interpretation/), [elementos](https://digitalambler.com/2018/01/14/on-elemental-assignments-of-the-geomantic-figures/) | Contraste con Greer |

**Lo que no está verificado palabra por palabra.** Las tablas de Agrippa se pasaron a un
valor (favorable, neutro, desfavorable) y una frase corta a partir de una lectura resumida del
texto, no de una transcripción. El valor es una interpretación: "largo pero termina bien", por
ejemplo, quedó como neutro. Si una celda te parece mal, el texto original manda.

## El escudo

1. Cuatro Madres, con 16 tiradas de par o impar del generador criptográfico del navegador.
2. Hijas: la transposición de las Madres (la Hija 1 son las cuatro cabezas, y así).
3. Sobrinas, Testigos y Juez: suma fila por fila; igual paridad da dos puntos, distinta da uno.
4. Reconciliador: Juez más Madre 1.
5. Casas 1 a 12: Madres, Hijas y Sobrinas, en ese orden.

El Juez siempre suma puntos pares, así que solo puede ser una de ocho figuras. Si no, la
tirada se corta. La prueba recorre las 65.536 combinaciones posibles de Madres.

## Los pasos del veredicto

**1. Perfección (G2).** ¿Se encuentran la figura de la casa 1 (tú) y la de la casa del tema?

- *Ocupación*: es la misma figura en las dos casas.
- *Conjunción*: una de las dos pasa a una casa vecina de la otra. Quien se mueve pone el esfuerzo.
- *Mutación*: las dos aparecen juntas en otro lugar de la carta.
- *Traslación*: una tercera figura aparece junto a las dos. Si es desfavorable, el asunto se
  concreta con malos ratos.

**2. Calidad de la figura en la casa del tema (A contrastado con G1 y W).** Que algo se
concrete no quiere decir que convenga: son dos preguntas distintas (DA). La figura solo inclina
el veredicto cuando las dos fuentes coinciden. Si una es neutra se menciona como matiz, y si se
contradicen se dice y no decide.

**3. Juez y Testigos (G1).**

| Juez | Dos Testigos favorables | Mezclados | Dos Testigos desfavorables |
|---|---|---|---|
| Favorable | Muy bueno | Bueno, con esfuerzo | Algo malo |
| Desfavorable | Algo bueno, con costo | Algo malo | Muy malo |
| Populus o Coniunctio | Algo bueno | Abierto | Algo malo |
| Via | Algo malo | Abierto | Algo bueno |

**4. Aspectos (G2 y DA).** Solo matizan: nunca cuentan como perfección.

**5. Reconciliador (G2).** Se usa cuando la carta y el Juez se contradicen. No informa nada si la
Madre 1 es Populus (repite al Juez) ni si el Juez es igual a la Madre 1 (siempre da Populus).

### Tabla de decisión

| | Sin nada en contra | Con algo en contra |
|---|---|---|
| **Hay perfección** | Sí | Sí, pero… |

"En contra" es: casa desfavorable, Juez inclinado en contra, aspectos solo desfavorables o un
puente desfavorable.

| Sin perfección | Veredicto |
|---|---|
| Aspectos solo favorables, y no están en contra la casa y el Juez a la vez | Depende de… |
| Casa favorable o Juez a favor | No, salvo que… |
| Nada a favor | No |

### Temas con regla propia

- **Salud.** La casa 6 es la dolencia, así que encontrarse con ella no es buena noticia. Decide si la
  figura dice que el malestar cede (A). La lectura es un complemento: no reemplaza a un médico.
- **Objeto perdido.** Casa 4 y figuras estables o móviles (G2): estable, sigue donde quedó; móvil, se
  movió. Que haya perfección dice si vuelve a ti.
- **Asunto oculto.** Un "sí" significa que hay algo escondido que te toca. No se da vuelta.
- **General.** Sin casa: solo Juez y Testigos.

### El sentido de la pregunta

En "¿me van a despedir?", que el trabajo se mantenga es un **no**. Por eso la app pregunta qué
significa un "sí" y lo sugiere según el texto. Si el sentido es "termina o se pierde", la respuesta
se invierte sin cambiar el análisis. Es una regla de la app, no de los autores.

## Dónde no coinciden las fuentes

| Punto | Posturas | Qué hace la app |
|---|---|---|
| Aspectos | Greer: uno favorable sin contradicción afirma. Block: solo matizan | "Depende de…" |
| Amissio en el amor | Greer y W, favorable. Agrippa, conflicto | No decide |
| Carcer y Tristitia en el hogar | W, favorables para tierra y propiedad. Agrippa, pérdida | No deciden |
| Via | Agrippa, buena en casi toda casa. W, mala salvo en viajes. Greer, invierte | Como Juez invierte; en la casa decide solo donde coinciden |
| Albus | Greer, buena pero débil. Agrippa, mala en varias casas | No decide donde chocan |
| Objeto perdido | Greer, casa 4. Agrippa trata lo perdido en la casa 2 | Casa 4 |
| Casas 12 y 1 como vecinas | La mayoría sí. Pietro de Abano no | Sí |

## Elemento y planeta

No se usan para calcular ni se envían al modelo: la app los tuvo sin fuente y se quitaron. Quedan
aquí como referencia. El planeta coincide en todas las fuentes consultadas. El elemento es el
sistema "interno" (W y DA); otros sistemas reparten distinto. El signo zodiacal cambia tanto de una
fuente a otra que se dejó fuera.

| Figura | Planeta | Elemento |
|---|---|---|
| Via | Luna | Agua |
| Populus | Luna | Agua |
| Fortuna Major | Sol | Tierra |
| Fortuna Minor | Sol | Fuego |
| Acquisitio | Júpiter | Aire |
| Laetitia | Júpiter | Fuego |
| Puella | Venus | Agua |
| Amissio | Venus | Fuego |
| Coniunctio | Mercurio | Aire |
| Albus | Mercurio | Agua |
| Puer | Marte | Aire |
| Rubeus | Marte | Aire |
| Carcer | Saturno | Tierra |
| Tristitia | Saturno | Tierra |
| Caput Draconis | Nodo norte | Tierra |
| Cauda Draconis | Nodo sur | Fuego |

## Qué quiere decir "más preciso"

Que la misma tirada da siempre el mismo veredicto, que cada paso tiene fuente y que el texto no
puede contradecir el cálculo. No es una promesa de acierto: eso solo lo muestra la bitácora, cuando
registras qué ocurrió de verdad.
