# Roman-rite evening resolution — contribution candidate

Independent ES module, no app dependencies. `resolveEvening(today, tomorrow, tomorrowDate)` consumes already-resolved Romcal occurrences; `resolveAt` is a thin local-time adapter. A future upstream PR should separate the pure rubrics from the app's chosen civil-hour convention. No alteration to `day()`, transfers or definitions.

## Sources and comparison

- Universal Norms on the Liturgical Year and Calendar (Paul VI, 1969), nos. 3, 11, 13, 19, 28, 59, 61: https://www.catholicculture.org/culture/library/view.cfm?recnum=10842
- Présentation générale de la Liturgie des Heures, nos. 204, 208–213, 225, 231, pp. 37–40: https://liturgie.catholique.fr/wp-content/uploads/sites/11/2024/04/PRESENTATION_GENERALE_DE_LA_LITURGIE_DES_HEURES.pdf
- Source inspection of loth-code (MIT), pinned f7791c40b1e6e4d48dd6b57115291f107061caed: https://github.com/vagdur/loth-code/blob/f7791c40b1e6e4d48dd6b57115291f107061caed/src/calendar/index.ts#L112-L162 and https://github.com/vagdur/loth-code/blob/f7791c40b1e6e4d48dd6b57115291f107061caed/src/calendar/celebrationRanking.ts#L651-L694 . Architectural inspiration, independent implementation, no code copied.
- Independent source comparison: LiturgicalCalendarAPI (Apache-2.0), e61480ff356b8464ece97a13da7c112b25943d05, https://github.com/Liturgical-Calendar/LiturgicalCalendarAPI/blob/e61480ff356b8464ece97a13da7c112b25943d05/src/Models/Calendar/LiturgicalEventCollection.php#L1520-L1867 . Its vigil logic uses separate grade/Lord-BVM heuristics, excludes All Souls, Ash Wednesday, Holy Week weekdays and Easter octave weekdays; its equal-grade branch may issue a warning rather than retain the current office. It treats Easter Vigil as a vigil event; our module deliberately does not equate it with First Vespers. No PHP source copied. Public JSON endpoint not accessible from research tool; live comparison is supplementary, not a build or runtime dependency.
- AELF independent office checks: https://www.aelf.org/2026-04-11/romain/vepres and https://www.aelf.org/2027-04-03/romain/vepres (Easter octave Saturday yields to Sunday II of Easter); https://www.aelf.org/2026-04-04/france/vepres (Holy Saturday retains its proper Vespers); https://www.aelf.org/2024-11-02/romain/vepres (All Souls Saturday keeps its own office); https://www.aelf.org/2025-11-01/romain/vepres (All Saints retains own Vespers when Nov 2 is Sunday). No AELF text bundled.

## Decisions and limits

Use numbered canonical groups, not Romcal's internal subcategory order. Equal groups retain current Vespers per no. 61. The pinned Romcal Assumption definition has erroneous class 2 (already documented SPEC §23); comparison only treats it as class 3, not a change to daily calendar. Easter octave weekdays are not independent solemnities with First Vespers. The octave Saturday exception reflects the actual office. Sunday Lord feasts may have First Vespers. All Souls has no First Vespers even if classified as solemnity. This is a wallpaper-oriented adapter to the resolved Mass calendar, not a complete breviary engine; the distinct office of an All Souls Sunday, local pastoral exceptions, vigil Mass obligations and actual service times are not resolved. Holy Thursday uses the configurable evening hour as a proxy for the Mass of the Lord's Supper; Easter Vigil is not advanced automatically at that hour. Until a separately specified vigil convention is implemented, Easter begins at civil midnight in the app. No sunset calculation. Special decrees must be reviewed independently; do not infer general office rules from a vigil Mass decree.

## Upstream contributions

1. **Paris proper**: already isolated in root apply.mjs, audit.json and paris-local-corrections.test.ts. Retain the six source-backed changes as a separate patch and verify against current upstream before submitting; no calendar change in V0.8.
2. **Evening concurrence**: this pure module, tests and decision log. Port into Roman1969 rubric types as a separate proposed change, not Android code.
3. **Impediments/transfer trace**: currently in engine-entry.mjs, future independent upstream proposal. Do not mix with evening resolution.

No external PR opened. Do not publish without explicit decision. Differential fixture is derived from the exact distributed V0.7.2 APK (not a rebuilt approximation), 2000–2040 inclusive. The app remains offline.
