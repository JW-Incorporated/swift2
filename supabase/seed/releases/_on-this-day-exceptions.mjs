// Stories the On This Day build check should leave alone.
//
// The check (scripts/lib/on-this-day-guard.mjs) stops the build when a story
// filed as `release` or `tour` sits a day or two from the date the ledger
// gives the release or tour night it names: usually one of the two dates is
// wrong. Sometimes it is not: a listening party the night before a release, a
// rehearsal the day before a show. Such a story is a different event, and it
// goes here.
//
//   '<story slug>': '<why it is a different event, in a sentence>'
//
// Check the cited sources first. An entry with no reason clears nothing.
//
// It lives beside _day-check.mjs, the other half of the date ledger's checks
// (docs/specs/2026-12-23-on-this-day.md §11), in a folder whose loaders all
// skip files that start with "_": it is about the rows, it is not a row.

export default {};
