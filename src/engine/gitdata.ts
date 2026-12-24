/** Names of Git: settings, placeholders of formats, and attributes. Names follow the reference of Git 2.56; the texts are our own. */

const table = (s: string): Map<string, string> => new Map(s.trim().split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)]; }));

/** Settings. `*` stands for a name in the middle, e.g. `branch.*.remote`. */
export const SETTINGS = table(`
user.name|Your name in commits.
user.email|Your email address in commits.
user.signingKey|Key that signs your commits and tags.
user.useConfigOnly|With \`true\`, Git never guesses your name and address.
author.name|Name for the author, if it differs from \`user.name\`.
author.email|Email address for the author, if it differs from \`user.email\`.
committer.name|Name for the committer, if it differs from \`user.name\`.
committer.email|Email address for the committer, if it differs from \`user.email\`.
core.editor|Editor for messages, e.g. \`vim\` or \`code --wait\`.
core.pager|Program that shows long output, e.g. \`less\` or \`delta\`.
core.autocrlf|Line ends: \`true\` writes Windows line ends into the files, \`input\` only cleans them for commits, \`false\` changes nothing.
core.eol|Line ends of text files: \`lf\`, \`crlf\` or \`native\`.
core.safecrlf|Warn or stop if a change of line ends cannot be undone.
core.excludesFile|Your own ignore file for all repositories.
core.attributesFile|Your own attributes file for all repositories.
core.hooksPath|Directory with the hooks, instead of \`.git/hooks\`.
core.ignoreCase|Capital and small letters in file names are the same. Git sets this itself.
core.fileMode|Notice changes of the executable bit.
core.symlinks|Write symbolic links as real links.
core.bare|The repository has no working tree.
core.worktree|Path of the working tree.
core.longpaths|Allow paths with more than 260 characters on Windows.
core.sshCommand|Command for SSH connections, e.g. with another key.
core.compression|Compression level from -1 to 9.
core.abbrev|How many characters short commit IDs have.
core.quotePath|Show unusual characters in file names as numbers. \`false\` shows them as they are.
core.whitespace|Which whitespace counts as an error.
core.commentChar|Character for comment lines in messages, instead of \`#\`.
core.commentString|Text for comment lines in messages, instead of \`#\`.
core.fsmonitor|Use the file system monitor. \`git status\` gets faster.
core.untrackedCache|Remember untracked files. \`git status\` gets faster.
core.preloadIndex|Read the file states with several threads.
core.commitGraph|Use the commit graph file.
core.sparseCheckout|Write only a part of the files.
core.sparseCheckoutCone|Choose whole directories in the sparse checkout.
core.logAllRefUpdates|Keep reflogs.
core.repositoryFormatVersion|Version of the repository format. Git sets this itself.
core.sharedRepository|Let other users write to the repository.
core.askPass|Program that asks for passwords.
core.gitProxy|Command for connections over the Git protocol.
core.precomposeUnicode|On macOS: store accents in file names as other systems do.
core.protectNTFS|Refuse file names that are dangerous on Windows.
core.protectHFS|Refuse file names that are dangerous on macOS.
core.hideDotFiles|On Windows: hide files that begin with a dot.
core.fscache|On Windows: remember file states for speed.
init.defaultBranch|Name of the first branch in new repositories.
init.templateDir|Directory with template files for new repositories.
init.defaultObjectFormat|Kind of object IDs in new repositories: \`sha1\` or \`sha256\`.
init.defaultRefFormat|How new repositories store references: \`files\` or \`reftable\`.
clone.defaultRemoteName|Name of the remote after a clone, instead of \`origin\`.
clone.rejectShallow|Refuse to clone a shallow repository.
pull.rebase|\`true\` puts your commits on top when you pull, \`false\` merges, \`merges\` keeps merge commits.
pull.ff|\`only\` refuses to pull if the histories have diverged. \`false\` always makes a merge commit.
push.default|What a push without a branch sends: \`simple\`, \`current\`, \`upstream\`, \`matching\` or \`nothing\`.
push.autoSetupRemote|Set the upstream by itself on the first push.
push.followTags|Also send tags with a message.
push.gpgSign|Sign pushes.
push.recurseSubmodules|Check or send the commits of submodules.
push.useForceIfIncludes|Make \`--force-with-lease\` stricter.
fetch.prune|Delete remote-tracking branches that no longer exist on the remote, on each fetch.
fetch.pruneTags|Also delete tags that no longer exist on the remote.
fetch.parallel|How many fetches run at once. \`0\` chooses by itself.
fetch.recurseSubmodules|Also get submodules.
fetch.writeCommitGraph|Write a commit graph after each fetch.
fetch.fsckObjects|Check the received objects.
fetch.all|Fetch from all remotes by default.
merge.ff|\`false\` always makes a merge commit, \`only\` never does.
merge.tool|Program for \`git mergetool\`.
merge.guitool|Program for \`git mergetool --gui\`.
merge.conflictStyle|How to show conflicts: \`merge\`, \`diff3\` or \`zdiff3\`. The last two also show the common ancestor.
merge.autoStash|Stash local changes before a merge and bring them back after.
merge.log|Put the subjects of the merged commits into the message.
merge.stat|Show a summary after a merge.
merge.renames|Look for renamed files.
merge.renameLimit|Stop to look for renames if there are more files than this.
merge.verifySignatures|Check that merged commits have a valid signature.
merge.*.driver|Command that merges these files.
merge.*.name|Description of this merge driver.
mergetool.keepBackup|Keep \`.orig\` files after a merge.
mergetool.prompt|Ask before each file.
mergetool.*.cmd|Command that starts this merge program.
mergetool.*.path|Path of this merge program.
mergetool.*.trustExitCode|The exit code of the program says if the merge worked.
rebase.autoStash|Stash local changes before a rebase and bring them back after.
rebase.autoSquash|Move \`fixup!\` and \`squash!\` commits to their target.
rebase.updateRefs|Also move other branches that point at the moved commits.
rebase.abbreviateCommands|Use one letter for the commands in the list.
rebase.missingCommitsCheck|What to do if a commit was deleted from the list: \`ignore\`, \`warn\` or \`error\`.
rebase.stat|Show what changed since the old base.
rerere.enabled|Remember how you solved conflicts, and do it again.
rerere.autoUpdate|Stage files that were solved this way.
commit.gpgSign|Sign all commits.
commit.template|File with a template for the message.
commit.verbose|Show the changes in the editor below the message.
commit.cleanup|How to clean the message.
commit.status|Show the state in the editor.
tag.gpgSign|Sign all tags.
tag.sort|Order of the tags, e.g. \`-version:refname\`.
branch.autoSetupRebase|Set new branches to rebase on a pull.
branch.autoSetupMerge|When new branches get an upstream.
branch.sort|Order of the branches, e.g. \`-committerdate\`.
branch.*.remote|Remote of this branch.
branch.*.merge|Upstream branch of this branch.
branch.*.rebase|Rebase this branch on a pull.
branch.*.pushRemote|Remote for pushes of this branch.
branch.*.description|Description of this branch.
branch.*.mergeOptions|Options for merges into this branch.
remote.*.url|Address of this remote.
remote.*.pushurl|Address for pushes to this remote.
remote.*.fetch|Which branches to get and where to store them.
remote.*.push|Which branches to send.
remote.*.prune|Delete remote-tracking branches that no longer exist on this remote.
remote.*.tagOpt|Which tags to get, e.g. \`--no-tags\`.
remote.*.mirror|Pushes make the remote equal to this repository.
remote.*.proxy|Proxy for this remote.
remote.*.promisor|This remote can give missing objects later.
remote.*.partialclonefilter|Objects that a fetch from this remote leaves out.
remote.pushDefault|Remote for pushes, if it differs from the one for fetches.
submodule.recurse|Commands also work on the submodules.
submodule.fetchJobs|How many submodules to get at once.
submodule.*.path|Directory of this submodule.
submodule.*.url|Address of this submodule.
submodule.*.branch|Branch that \`git submodule update --remote\` follows.
submodule.*.update|How to update this submodule: \`checkout\`, \`rebase\`, \`merge\` or \`none\`.
submodule.*.ignore|Which changes in this submodule to ignore.
submodule.*.shallow|Get this submodule with only one commit.
submodule.*.active|Use this submodule.
submodule.*.fetchRecurseSubmodules|Also get submodules of this submodule.
diff.algorithm|Way to find the changes: \`myers\`, \`minimal\`, \`patience\` or \`histogram\`.
diff.tool|Program for \`git difftool\`.
diff.guitool|Program for \`git difftool --gui\`.
diff.external|Command that shows all changes.
diff.colorMoved|Use other colors for lines that were only moved.
diff.colorMovedWS|How to treat whitespace when it looks for moved lines.
diff.context|How many unchanged lines to show around each change.
diff.interHunkContext|Join changes with at most this many unchanged lines between them.
diff.mnemonicPrefix|Use letters such as \`i/\` and \`w/\` that say what is compared.
diff.noPrefix|No \`a/\` and \`b/\` before the names.
diff.renames|Look for renamed files. \`copies\` also looks for copied files.
diff.renameLimit|Stop to look for renames if there are more files than this.
diff.submodule|How to show changes in submodules.
diff.ignoreSubmodules|Which changes in submodules to ignore.
diff.indentHeuristic|Move the borders of changes so that they are easier to read.
diff.wsErrorHighlight|Where to mark whitespace errors.
diff.wordRegex|What counts as a word.
diff.orderFile|File with the order of the files.
diff.relative|Show only files below the current directory.
diff.statNameWidth|Width of the names in summaries.
diff.*.textconv|Command that turns these files into text.
diff.*.command|Command that shows changes of these files.
diff.*.xfuncname|Regular expression for function names in these files.
diff.*.wordRegex|What counts as a word in these files.
diff.*.binary|Treat these files as binary.
diff.*.cachetextconv|Remember the converted text.
difftool.prompt|Ask before each file.
difftool.*.cmd|Command that starts this diff program.
difftool.*.path|Path of this diff program.
difftool.trustExitCode|Stop if the program ends with an error.
log.date|How to show dates, e.g. \`relative\` or \`iso\`.
log.decorate|Show branches and tags next to the commits.
log.follow|Go on beyond renames for a single file.
log.abbrevCommit|Show short commit IDs.
log.showSignature|Check and show signatures.
log.mailmap|Use \`.mailmap\` to correct names.
log.diffMerges|How to show merges.
log.excludeDecoration|Branches and tags that are not shown next to commits.
format.pretty|Usual format of \`git log\`.
format.signOff|Add \`Signed-off-by\` to patches.
format.subjectPrefix|Text in the brackets of the subject.
format.outputDirectory|Directory for patches.
format.to|Address for \`To:\`.
format.cc|Address for \`Cc:\`.
format.coverLetter|Write a cover letter.
format.thread|Link the emails to a thread.
format.attach|Send patches as attachments.
status.short|Show the short form.
status.branch|Show the branch in the short form.
status.showUntrackedFiles|How to show untracked files: \`no\`, \`normal\` or \`all\`.
status.showStash|Show the number of stashes.
status.submoduleSummary|Show a summary of the submodules.
status.aheadBehind|Count how far the branch is ahead and behind.
status.relativePaths|Show paths relative to the current directory.
stash.showPatch|Show the changed lines in \`git stash show\`.
stash.showStat|Show a summary in \`git stash show\`.
stash.showIncludeUntracked|Show untracked files in \`git stash show\`.
color.ui|When to use colors: \`auto\`, \`always\` or \`false\`.
color.branch|Colors in \`git branch\`.
color.diff|Colors in changes.
color.status|Colors in \`git status\`.
color.interactive|Colors in interactive questions.
color.grep|Colors in \`git grep\`.
color.pager|Colors in the pager.
color.*.*|Color for this part of the output.
column.ui|Show lists in columns.
pager.*|Use a pager for this command, or which one.
credential.helper|Program that remembers passwords, e.g. \`manager\`, \`osxkeychain\` or \`cache\`.
credential.username|User name if the address has none.
credential.useHttpPath|Use other passwords for each path of a server.
credential.*.helper|Program that remembers passwords for this address.
credential.*.username|User name for this address.
credential.*.provider|How the Git Credential Manager logs in to this address.
http.proxy|Proxy for HTTP and HTTPS.
http.sslVerify|Check the certificate of the server.
http.sslCAInfo|File with certificates to trust.
http.sslCAPath|Directory with certificates to trust.
http.sslCert|Your own certificate.
http.sslKey|Key of your own certificate.
http.sslBackend|Library for encryption: \`openssl\` or \`schannel\`.
http.sslVersion|Oldest version of encryption to accept.
http.postBuffer|Size of the send buffer in bytes. It rarely helps against errors.
http.extraHeader|Another header for each request.
http.userAgent|Name of the client for the server.
http.version|Version of HTTP.
http.cookieFile|File with cookies.
http.followRedirects|Follow redirects of the server.
http.lowSpeedLimit|Stop if fewer bytes per second arrive for the time in \`http.lowSpeedTime\`.
http.lowSpeedTime|How many seconds the speed can be too low.
http.*.proxy|Proxy for this address.
http.*.sslVerify|Check the certificate of this server.
http.*.sslCAInfo|File with certificates to trust for this address.
http.*.extraHeader|Another header for requests to this address.
url.*.insteadOf|Addresses that begin with this text begin with the address of the section instead.
url.*.pushInsteadOf|The same, only for pushes.
include.path|Read this settings file too.
includeIf.*.path|Read this settings file too, if the condition is true.
gpg.format|Kind of signatures: \`openpgp\`, \`x509\` or \`ssh\`.
gpg.program|Program for signatures.
gpg.*.program|Program for this kind of signatures.
gpg.ssh.allowedSignersFile|File with SSH keys to trust.
gpg.ssh.defaultKeyCommand|Command that prints the SSH key to use.
gpg.minTrustLevel|How much a key must be trusted.
filter.*.clean|Command that changes the files for the commit.
filter.*.smudge|Command that changes the files for the working tree.
filter.*.process|Command that does both for many files.
filter.*.required|Stop if the filter fails.
lfs.*|Setting of Git LFS.
lfs.*.*|Setting of Git LFS for this address.
safe.directory|Trust repositories in this directory even if they belong to someone else.
safe.bareRepository|When to use repositories without a working tree: \`all\` or \`explicit\`.
protocol.version|Version of the protocol. \`2\` is the default.
protocol.allow|Which protocols to allow.
protocol.*.allow|Allow this protocol: \`always\`, \`never\` or \`user\`.
help.autoCorrect|What to do about typing errors in commands: a time in tenths of a second, \`prompt\`, \`immediate\` or \`never\`.
help.format|How to show manuals: \`man\`, \`info\` or \`web\`.
help.browser|Browser for manuals.
advice.*|Show or hide this hint.
interactive.diffFilter|Command that colors changes in the interactive modes.
interactive.singleKey|Answer with one key, without Enter.
sequence.editor|Editor for the list of a rebase.
gc.auto|Clean up after this many loose objects. \`0\` turns it off.
gc.autoDetach|Clean up in the background.
gc.autoPackLimit|Clean up after this many packs.
gc.pruneExpire|Remove unused objects that are older than this.
gc.reflogExpire|Remove reflog entries that are older than this.
gc.reflogExpireUnreachable|Remove reflog entries of lost commits that are older than this.
gc.writeCommitGraph|Write the commit graph during a cleanup.
gc.cruftPacks|Put unused objects into a pack of their own.
maintenance.auto|Clean up after some commands.
maintenance.strategy|Which tasks run regularly: \`none\`, \`gc\`, \`geometric\` or \`incremental\`.
maintenance.repo|Repository with regular maintenance.
maintenance.*.enabled|Run this task.
maintenance.*.schedule|How often to run this task.
index.version|Version of the index.
index.threads|How many threads read the index.
index.skipHash|Write the index faster, without a checksum.
index.sparse|Keep a small index for a sparse checkout.
feature.manyFiles|Settings that help repositories with many files.
feature.experimental|Try new settings early.
extensions.*|Feature that the repository needs. Git sets this itself.
pack.threads|How many threads pack objects.
pack.windowMemory|Memory limit for packing.
pack.packSizeLimit|Largest size of a pack.
pack.window|How many objects to compare.
pack.depth|Longest chain of differences.
transfer.fsckObjects|Check sent and received objects.
receive.denyCurrentBranch|What to do about a push to the branch that is checked out.
receive.denyNonFastForwards|Refuse pushes that overwrite the history.
receive.denyDeletes|Refuse to delete branches.
blame.ignoreRevsFile|File with commits that \`git blame\` ignores.
blame.date|How \`git blame\` shows dates.
blame.showEmail|Show addresses in \`git blame\`.
blame.coloring|Colors of \`git blame\`.
grep.lineNumber|Show line numbers in \`git grep\`.
grep.patternType|Kind of patterns: \`basic\`, \`extended\`, \`fixed\` or \`perl\`.
grep.column|Show the column in \`git grep\`.
grep.extendedRegexp|Use extended regular expressions in \`git grep\`.
checkout.defaultRemote|Remote to choose if several have the branch.
checkout.guess|Create a local branch from a remote branch with the same name.
checkout.workers|How many processes write files.
apply.whitespace|What to do with whitespace errors in patches.
am.threeWay|Try a three-way merge if a patch does not fit.
versionsort.suffix|Order of endings such as \`-rc\` in version tags.
web.browser|Browser to use.
gui.*|Setting of \`git gui\`.
sendemail.smtpServer|Mail server.
sendemail.smtpUser|User name for the mail server.
sendemail.smtpPass|Password for the mail server.
sendemail.smtpEncryption|Encryption for the mail server: \`tls\` or \`ssl\`.
sendemail.smtpServerPort|Port of the mail server.
sendemail.*|Setting of \`git send-email\`.
notes.rewriteRef|Notes to copy when commits are rewritten.
notes.displayRef|Other notes to show.
trailer.*.key|Text of this trailer.
trailer.separators|Characters between the name and the value of a trailer.
`);

/** Placeholders of `git log --format`. */
export const PRETTY = table(`
H|ID of the commit.
h|Short ID of the commit.
T|ID of the tree.
t|Short ID of the tree.
P|IDs of the parents.
p|Short IDs of the parents.
an|Name of the author.
aN|Name of the author, corrected by \`.mailmap\`.
ae|Email address of the author.
aE|Email address of the author, corrected by \`.mailmap\`.
al|Email address of the author, the part before \`@\`.
aL|Email address of the author before \`@\`, corrected by \`.mailmap\`.
ad|Date of the author. \`--date\` chooses the form.
aD|Date of the author, as in emails.
ar|Time since the change, e.g. \`3 days ago\`.
at|Date of the author as a Unix time.
ai|Date of the author, similar to ISO 8601.
aI|Date of the author in strict ISO 8601.
as|Date of the author as year, month and day.
ah|Date of the author, easy to read.
cn|Name of the committer.
cN|Name of the committer, corrected by \`.mailmap\`.
ce|Email address of the committer.
cE|Email address of the committer, corrected by \`.mailmap\`.
cl|Email address of the committer, the part before \`@\`.
cL|Email address of the committer before \`@\`, corrected by \`.mailmap\`.
cd|Date of the commit. \`--date\` chooses the form.
cD|Date of the commit, as in emails.
cr|Time since the commit, e.g. \`3 days ago\`.
ct|Date of the commit as a Unix time.
ci|Date of the commit, similar to ISO 8601.
cI|Date of the commit in strict ISO 8601.
cs|Date of the commit as year, month and day.
ch|Date of the commit, easy to read.
d|Branches and tags in brackets.
D|Branches and tags without brackets.
S|Name through which the commit was found.
e|Character set of the message.
s|Subject: the first line of the message.
f|Subject in a form for file names.
b|Message without the subject.
B|Whole message.
N|Notes of the commit.
GG|Output of the signature check.
G?|Result of the signature check as a letter: \`G\` is good, \`B\` bad, \`N\` none.
GS|Name of the signer.
GK|Key of the signature.
GF|Fingerprint of the key.
GP|Fingerprint of the main key.
GT|How much the key is trusted.
gD|Entry of the reflog, e.g. \`refs/stash@{1}\`.
gd|Entry of the reflog, short, e.g. \`stash@{1}\`.
gn|Name in the reflog.
gN|Name in the reflog, corrected by \`.mailmap\`.
ge|Email address in the reflog.
gE|Email address in the reflog, corrected by \`.mailmap\`.
gs|Message of the reflog entry.
m|Mark for the side: \`<\`, \`>\` or \`-\`.
n|Line break.
%|A percent sign.
`);

/** Named formats after `--pretty`. */
export const NAMED = table(`
oneline|ID and subject on one line.
short|ID, author and subject.
medium|ID, author, date and message. This is the default.
full|ID, author, committer and message.
fuller|Like \`full\`, with the dates.
reference|Short ID, subject and date, to mention a commit in a text.
email|As an email.
mboxrd|As an email, for mailbox files.
raw|The commit as Git stores it.
`);

/** Fields of `git for-each-ref`, `git branch` and `git tag`: `%(refname)`. */
export const FIELDS = table(`
refname|Name of the reference. \`:short\` leaves out \`refs/heads/\`.
objecttype|Type of the object, e.g. \`commit\` or \`tag\`.
objectsize|Size of the object.
objectname|ID of the object. \`:short\` shortens it.
objectmode|Mode of the file.
objectpath|Path of the file.
path|Path of the file.
stage|Stage in a conflict.
deltabase|Object that this one is stored as a difference to.
upstream|Upstream branch. \`:track\` shows how far it is ahead or behind.
push|Branch that a push goes to.
HEAD|\`*\` for the current branch, otherwise a space.
color|Changes the color.
align|Starts a column with this width.
if|Starts a condition: is the next part not empty?
then|Text if the condition is true.
else|Text if the condition is false.
end|Ends \`if\` or \`align\`.
symref|Reference that this one points at.
worktreepath|Path of the worktree that has this branch open.
ahead-behind|How many commits it is ahead and behind.
is-base|Mark for the branch that this commit most likely started from.
describe|Name based on the last tag.
subject|First line of the message.
body|Message without the subject.
contents|Whole message.
trailers|Trailers of the message.
author|Author with address and date.
authorname|Name of the author.
authoremail|Email address of the author.
authordate|Date of the author.
committer|Committer with address and date.
committername|Name of the committer.
committeremail|Email address of the committer.
committerdate|Date of the commit.
tagger|Person who made the tag, with address and date.
taggername|Name of the person who made the tag.
taggeremail|Email address of the person who made the tag.
taggerdate|Date of the tag.
creator|Person who made the tag or the commit.
creatordate|Date of the tag or the commit.
tag|Name in the tag object.
type|Type of the object behind the tag.
object|ID of the object behind the tag.
tree|ID of the tree.
parent|IDs of the parents.
numparent|Number of parents.
signature|Result of the signature check.
raw|The object as Git stores it.
version|Name, sorted as a version number.
`);

/** Names in `.gitattributes`: text when set, and after `-`. */
export const ATTRIBUTES: Record<string, [on: string, off?: string]> = {
  text: ['Text file: Git stores it with Unix line ends.', 'Git never changes the line ends.'],
  eol: ['Line ends in the working tree: `lf` or `crlf`.'],
  crlf: ['Older name of `text`.', 'Older form of `-text`.'],
  binary: ['Binary file: no changes of line ends, no text comparison and no text merge. Short for `-diff -merge -text`.'],
  diff: ['Show changes as text. With a name: use this diff driver.', 'Do not show changes; only say that the files differ.'],
  merge: ['Merge as text. With a name: use this merge driver, e.g. `union` or `ours`.', 'Never merge the text. In a conflict, your version stays.'],
  filter: ['Use this filter, e.g. `lfs` for Git LFS.', 'Use no filter.'],
  whitespace: ['Which whitespace counts as an error.', 'No whitespace is an error.'],
  ident: ['Replace `$Id$` in the file with the ID of the content.', 'Do not replace `$Id$`.'],
  'export-ignore': ['`git archive` leaves the file out.', '`git archive` packs the file.'],
  'export-subst': ['`git archive` fills in placeholders such as `$Format:%h$`.', '`git archive` leaves placeholders as they are.'],
  delta: ['Try to store the file as a difference to others.', 'Do not store the file as a difference. Good for large packed files.'],
  'working-tree-encoding': ['Character set of the file in the working tree. Git stores it as UTF-8.'],
  'conflict-marker-size': ['Length of the conflict markers.'],
  encoding: ['Character set for `gitk` and `git gui`.'],
  lockable: ['Git LFS: the file is read-only until you lock it.', 'Git LFS: the file cannot be locked.'],
  'linguist-language': ['GitHub: programming language of the file.'],
  'linguist-vendored': ['GitHub: code of others. It does not count for the language statistics.', 'GitHub: this is your own code.'],
  'linguist-generated': ['GitHub: generated file. It is hidden in changes and does not count for the statistics.', 'GitHub: this file is not generated.'],
  'linguist-documentation': ['GitHub: documentation. It does not count for the statistics.', 'GitHub: this file is not documentation.'],
  'linguist-detectable': ['GitHub: the file counts for the language statistics.', 'GitHub: the file does not count for the statistics.'],
  'gitlab-generated': ['GitLab: generated file. It is folded in changes.', 'GitLab: this file is not generated.'],
};
