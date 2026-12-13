// The same card as a list of steps, for a browser worker later and for a person now. The worker
// does one step at a time, checks `expect` on the page, and stops at the first one that is not
// true. `by: 'person'` marks what a worker must leave alone. Nothing in this folder opens a browser.
export const STEPS_VERSION = 2;
const CLI = 'node scripts/social/groups/cli.mjs';

/** On any of these the worker closes the tab, runs `run` if there is one, and tells the person. It never tries again by itself. */
export const stopSigns = (post, group) => [
  { sign: 'a security check, a login page, a limit, a warning or "you can\'t post right now"', run: `${CLI} record warning --group ${group.id} --note "what it said"` },
  { sign: 'the group says a post of ours was removed or declined', run: `${CLI} record removed --group ${group.id}` },
  { sign: 'the group says the post is pending or waits for an admin', run: `${CLI} record pending --card ${post.postId}`, then: 'do not post it again and do not write to the admin' },
  { sign: 'the rules of the group are not the ones listed here, or there are more of them', run: null, then: 'post nothing; a person reads them in full and updates the list of groups first' },
  { sign: 'any dialog, question or page that no step here describes', run: null, then: 'close it without an answer' },
  { sign: 'it is not clear whether the post went out', run: null, then: 'the card stays used, and Post is never pressed again' },
];

const PREVIEW = {
  do: 'Wait for the link preview and take it away with its X',
  expect: 'the box holds the text alone: the address stays in the text, and no preview or picture is left. If the preview cannot be removed, stop',
};

export function stepsFor(post, group) {
  const recheck = `${CLI} recheck --card ${post.postId}`;
  const person = { by: 'person' };
  const steps = [
    { do: 'Check that no other job is using this Facebook account', expect: 'nothing else is running' },
    { do: 'Run the check', run: recheck, expect: 'exit code 0' },
    { do: 'Open the group', open: group.url, expect: `the page says "${group.name}" and shows that we are a member` },
    { do: 'Open the rules of the group', expect: 'they say what is listed here, and nothing more', rules: group.rules, rulesRead: group.rulesRead },
    { ...person, do: 'Read the newest posts for a minute', expect: 'nobody posted the same thing today, and nothing sad is going on' },
    { do: 'Open the box to write a post', expect: 'it posts as the personal profile, not as a Page, and not anonymously' },
    { do: 'Paste the text', text: post.text, expect: 'the box holds this text exactly' },
    ...(post.namesSite ? [PREVIEW] : [{ do: 'Look at the box once more', expect: 'no link preview and no picture' }]),
    { ...person, do: 'Run the check again and note that Post is about to be pressed', run: `${CLI} record pressing --card ${post.postId} --actor person`, expect: 'exit code 0' },
    { ...person, do: 'Press Post, once', expect: 'the post shows in the group, or the group says an admin has to approve it' },
    { do: 'Note that it is up. If it waits for an admin, use the stop sign for that', run: `${CLI} record posted --card ${post.postId}`, expect: 'exit code 0' },
  ];
  return {
    version: STEPS_VERSION, post,
    group: { id: group.id, name: group.name, url: group.url, rulesReadOn: group.rulesReadOn },
    stopSigns: stopSigns(post, group),
    steps: steps.map((step, index) => ({ n: index + 1, by: 'worker', ...step })),
  };
}
