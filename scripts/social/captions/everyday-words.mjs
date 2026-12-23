// Everyday words of a fan's caption, for captions/by-hand-rules.mjs: a rewritten caption may use a word that the piece
// does not have only when the site's archive writes it in small letters somewhere, or when it stands here.
//
// WHY A LIST. The archive is about her work, so it is rich in "vault", "bridge" and "setlist" and poor in "honestly",
// "yikes" and "squint": measured on 2026-12-23, a quarter of 295 common chat words were missing from it, and three of
// the eight reel captions then in the queue used one such word. Without this list the guard would throw away good
// rewrites for a word like "solved".
//
// WHAT MAY STAND HERE. Plain words only. No name of a person, a place, a brand, a team or a work; no word that is
// mostly a first name ("will", "mark", "grace", "rose", "jack", "drew" are left out on purpose, and count only where
// the archive itself writes them small); no word about a break-up, blame or hurt feelings (by-hand-rules.mjs refuses
// those anyway). Adding a word is safe when it is none of these. A word missing here costs one retry, never a post.
export const EVERYDAY = new Set(`
  i've i'd i'll you'd you'll you've we'd we'll we've they'd they'll they've it'd it'll who'd who'll that'd that'll here's there's what's how's let's
  ain't aren't can't couldn't didn't doesn't don't hadn't hasn't haven't isn't shouldn't wasn't weren't won't wouldn't y'all yall
  ok okay omg yep yeah yes yup nope nah hmm wow whoa hey hi hello oh ooh ah aha oops whew phew yay yikes ugh huh eh lol lmao ngl tbh btw fyi imo idk rn pls bc brb u
  gonna gotta wanna kinda sorta lemme gimme dunno
  actually apparently basically casually certainly clearly completely constantly deeply definitely easily entirely especially eventually exactly extremely
  finally frankly fully genuinely gladly happily hardly honestly hugely immediately incredibly instantly ironically lately literally loudly mostly nearly neatly
  normally obviously occasionally oddly officially originally otherwise overall particularly perfectly personally plainly possibly practically precisely
  probably properly purely quickly quietly rarely really recently ridiculously roughly sadly seriously simply slightly slowly somehow somewhat strangely
  suddenly surely technically thankfully totally truly typically ultimately usually utterly weirdly wildly chronologically endlessly desperately
  anybody anyone anything anymore anyway anywhere everybody everyone everything everywhere nobody nothing nowhere somebody someone something sometime somewhere whichever whatever whenever wherever
  absurd adorable alright amazing awesome awful bonkers brilliant busy calm chaotic cheeky clever comfy cool corny cozy crazy cute dizzy dramatic emotional endless
  enormous epic excellent exciting extra fair fancy fantastic feral fine flat fresh fun funny giant gigantic glad gorgeous grand great handy happy hilarious honest
  huge hyped iconic impossible impressive incredible insane intense lovely lucky mad magical massive mindblowing neat nerdy nice normal obsessed odd patient perfect
  plain pretty proud pure quick quiet quirky random ready ridiculous sane serious shocked silly simple sleepy smooth snug soft solid sorry special steady strange
  stunned stunning super surprised sweet tall tidy tight tiny tired unbelievable unexpected unfair unhinged unreal upside usual weird wide wild wonderful worth
  calmest coziest softest sweetest sweeter boldest shiniest oldest longest shortest biggest smallest loudest quietest fastest slowest neatest wildest rawest straighter
  admit adore adores agree answer appreciate ask assume bet bless blink blinked bookmark bookmarked bother bothered breathe breathing bring browse browsing built
  check checked checking click clicked clicks clock clocked clocking compare compared count counted counting counts dare decide decided dig digging double doubt
  dragging eat eating enjoy enjoyed enjoying excuse expect explain figure figured finish finished fit fits fitting flip flipping follow forget forgot forgotten
  gasp gasped glance glanced grab grabbed guess guessed guessing hop hype hyping imagine imagined jump jumped kidding laugh laughed laughing
  line lined listing measure measured melt melting mention need needing notice noticed owning pause paused peek pick picked plot plotting point pointed pop pops
  pretend pretending promise prove proven pull pulled putting read reading realize realized recheck refresh refreshing relax remember remembering remind
  reread rereading rest rewatch rewatched rewatching save saved scroll scrolled scrolling scrolls settle shrug sit sitting skip skipped slide sliding slip slips
  smile smiling solve solved solving sort sorted spot spotted spotting squint squinting stack stacked stare staring stop stopped stretch stretches swear swears
  swipe swiped swipes swiping tally tap tapped tapping taps tell testing text texting thank thanks throwing track tracking treats trust tugging typed typing
  undid undoes wait waiting wonder wondering zoom zoomed
  activated binge binged buzzing dreamed glitching glued overlooked revolves ruined spiral spiraling tolerates volunteered wedged bursts drives hints
  afternoon evening morning night tonight today tomorrow yesterday weekend midnight noon minute minutes moment moments second seconds hour hours lifetime
  answer bar bars bit bits bookmark brain breadcrumbs chart charts chills cipher citation citations clue clues coincidence corner detail details
  entry envy fact facts fan fans fav fave favorite favourite finger fingers fragment glimpse goodness grid guide gosh hashtag headcount homework idea ideas
  joke label labels length lens luck madness math maths mind minds nerd nerds nerves notes order page pages patience phone pic pics picture pile pocket
  proof prologue puzzle question questions quiz rabbit recap receipt receipts reminder row rows rundown saga scale screen screens screenshot shape sheet sheets
  shock size sizes spreadsheet stack starter stat stats story sum surprise symbol symbols tab tabs theorists thing things thrill thumb thumbs tile tiles
  timeline timelines tip total typo vibe vibes web whole width wonder zero
  lowercase continuous static content onward highkey lowkey halfway meanwhile nonstop sideways twice thrice maybe perhaps please
  spaces closets booklets vaults dusk rail fence fray puddle butterflies humans
  payoffs scrub rust bridging milling gawk boot raid ages surgical struts fistful gospel lapped fishing marvelous unflinching welcoming greats flown inlaid
  redefines lottery tearing outpaced fool moderating application interviewing mug fires snags smack derivative knitwear turreted racetrack romanticizes romanticizing
`.trim().split(/\s+/));
