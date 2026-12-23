# Exoplanet hunter

Find real planets in the light of real stars. First with your hands, then with an engine.

**Play it: https://amogh-code.github.io/exoplanet-hunter/**

![Kepler-90 and its eight planets, found from raw light](shots/kepler90.jpg)

NASA's Kepler telescope watched 207,617 stars for four years. All of that light is public, and a browser can read it straight from the archive. This page teaches you to find planets in it by hand, one idea at a time, then hands you an engine that does the same thing billions of times faster, on any of those stars.

No server, no account, no AI. Just arithmetic, in your browser.

## The plates

| | You | You learn |
|---|---|---|
| 1 | Drag a planet across a star | A planet is a dip in the light |
| 2 | Turn the dial | A year is the length that makes the dips line up |
| 3 | Match the shadow | Depth gives size, shape gives the path |
| 4 | Rub out the starspots | Remove the star's moods without removing the planet |
| 5 | Pull out the needles | One star, eight planets |
| 6 | Catch the liar | Half of all signals are pairs of stars |
| 7 | Hide a planet | Where the telescope goes blind |
| 8 | Search the sky | Any star Kepler ever watched, live |
| 9 | Check my work | Every hit and miss against NASA's list |

## How the engine works

`engine/engine.c` compiles to a 14 KB WebAssembly file.

1. **Flatten.** A Tukey biweight average slides along the light and follows the star's own changes. Several widths are used, narrower for spotted stars.
2. **Search.** Every short stretch gets a score for "it dips here". Fast folding adds those scores along every possible orbit from 0.5 days up to a third of the data, about 2 to 3 billion combinations of year, start and length. A signal must survive losing its single best dip.
3. **Fit.** A round planet crossing a star with a darker edge (quadratic limb darkening) is fitted to the folded dip.
4. **Doubt.** Eight questions: do odd and even dips match, is there a second dip, does it stand out, is it planet sized, does it have a floor, does it last as long as gravity says, is it steady, does the star's image shift?
5. **Repeat.** The planet is hidden and the search starts again.

## How well it works

A blind trial on stars chosen at random from NASA's lists, with the engine given nothing but the light. Stars used while adjusting the engine are not counted.

| 210 fresh stars | Result |
|---|---|
| Known planets found | 100 of 104 |
| ... of those, wrongly doubted by the eight questions | 6 |
| Extra signals on those stars that passed by mistake | 3 |
| Known impostors kept out | 56 of 60 |
| Quiet stars left in peace | 73 of 75 |
| Planet to star size ratio, middle value against NASA's | 0.9% larger |
| Sizes within 15% of NASA's | 71% |

The transit shape agrees with [batman](https://github.com/lkreidberg/batman) to within 6 parts in a million. On Kepler-93 it finds the same year as [Transit Least Squares](https://github.com/hippke/tls).

## What it can't do

- Confirm a planet. That takes other telescopes. A new signal here is most likely noise.
- Find an Earth around a star like the Sun. Plate 7 shows why.
- Find anything that crossed fewer than three times.
- Cope with young, heavily spotted stars.
- Spot every blended pair of stars.

## Run it

Any static server works:

```
python3 -m http.server
```

Tests:

```
node --test tests/engine.test.mjs        # the engine against known answers
node tests/play.mjs 1440x900             # plays every plate in Chrome (needs Playwright)
node tests/play.mjs 390x844              # the same at phone size
```

Rebuild the engine with `engine/build.sh` (needs clang and wasm-ld). `tools/` holds the scripts that made the data files. `index.html` is the start page, `play.html` is the project.

## Data and thanks

- Light curves: NASA Kepler mission, [MAST archive](https://archive.stsci.edu/kepler/), through [open data on AWS](https://registry.opendata.aws/kepler/)
- Planet and impostor lists: [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), Kepler Objects of Interest table
- Methods: [fast folding](https://arxiv.org/abs/2204.02398), [smoothing](https://arxiv.org/abs/1906.00966), [transit shape](https://arxiv.org/abs/astro-ph/0210099), [vetting](https://arxiv.org/abs/1710.06758)
- Fonts: IM Fell Double Pica by Igino Marini and B612 by Airbus, both SIL Open Font License

Built by [Amogh Sai Krishnan](https://amogh-code.github.io/)
