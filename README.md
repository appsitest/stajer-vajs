# Štajer Vajs

3D igra odprtega sveta v brskalniku: Slovenska Bistrica z okolico, Lokanja vas, 22 misij in ena velika veselica. Neuradna parodija; osebe in podjetja v igri so izmišljeni.

## Igranje

Igra je navadna spletna stran, zato je ni treba prevajati ali nameščati. Za zagon na svojem računalniku potrebuješ lokalni strežnik (na primer razširitev Live Server v VS Code), ker brskalnik ob dvokliku na `index.html` ne naloži slik tal.

| Tipka | Dejanje |
| --- | --- |
| W A S D | hoja in vožnja, S tudi vzvratno |
| Shift | tek |
| F | v vozilo in iz njega |
| Klik ali X | udarec, strel ali hupa |
| Q | klobasa ali bučomet |
| Preslednica | skok, ročna zavora |
| E, R, C | nakup, radio, menjava lika |
| M, P | zemljevid, premor |

## Objava na GitHub Pages

1. Naloži vse datoteke v repozitorij, tudi mapo `tla` in datoteko `.nojekyll`.
2. Odpri **Settings → Pages**.
3. Pri **Source** izberi **Deploy from a branch**, nato vejo `main` in mapo `/ (root)`.
4. Čez kakšno minuto je igra na naslovu `https://uporabnik.github.io/repozitorij/`.

## Shranjevanje

Napredek se shrani v brskalniku vsakega igralca (`localStorage`). Vsak ima zato svojega, nihče ne vidi tujega in se ne prenaša med napravami. Izbriše se, če igralec pobriše podatke strani.

## Datoteke

- `index.html`: stran, meni in prikaz
- `game.js`: vožnja, promet, policija, misije
- `extra.js`: živali, prikolica, prizorišče veselice
- `misije.js`: dodatne misije (izpit, plakati, šranga, derbi, buča, harmonika)
- `world.js`, `models.js`: gradnja sveta, modeli in zvok
- `bridges.js`: mostovi, nadvozi, klančine, struge in potoki
- `podrobnosti.js`: podrobnosti hiš, dvorišč in ulic, ki se gradijo sproti okoli igralca
- `gfx.js`: listje, trava, odsevi in končna obdelava slike
- `city.js`, `trees.js`, `relief.js`, `tla/`: podatki o mestu

Ob spremembi datotek `.js` v `index.html` povečaj številko `?v=`, da brskalniki ne vzamejo starih iz predpomnilnika.

## Viri podatkov

Ob objavi morajo navedbe virov ostati v igri in tukaj.

- Ceste, stavbe in imena: © avtorji [OpenStreetMap](https://www.openstreetmap.org/copyright), licenca ODbL (velja tudi za podatke v `city.js`)
- Letalski posnetek: © Geodetska uprava Republike Slovenije, DOF 2023
- Višine, strehe in drevesa: lidar, Agencija RS za okolje
- Daljni relief: Terrain Tiles, EU-DEM, SRTM
- 3D prikaz: [three.js](https://threejs.org), licenca MIT
