/** Facts about GitHub Actions, as of December 2026: events, actions, contexts and permissions. */

const rows = (text: string) => text.trim().split('\n').map(l => l.split('|'));

export interface EventInfo { text: string; keys: string[]; types: string[] }
/** event | meaning | keys below it | activity types */
export const EVENTS = new Map<string, EventInfo>(rows(`
branch_protection_rule|Branch protection rules change.|types|created edited deleted
check_run|A single check of a commit changes.|types|completed created rerequested requested_action
check_suite|All checks of one app for a commit finish.|types|completed
create|A branch or tag is created.||
delete|A branch or tag is deleted.||
deployment|A deployment is created.||
deployment_status|A deployment gets a new status.||
discussion|A discussion is created or changed.|types|created edited deleted transferred pinned unpinned labeled unlabeled locked unlocked category_changed answered unanswered
discussion_comment|A comment on a discussion is created or changed.|types|created edited deleted
fork|Someone forks the repository.||
gollum|A page of the wiki is created or updated.||
image_version|A new version of a custom runner image is available.|types names versions|created ready deleted
issue_comment|A comment on an issue or a pull request is created or changed.|types|created edited deleted
issues|An issue is opened or changed.|types|opened edited deleted transferred pinned unpinned closed reopened assigned unassigned labeled unlabeled locked unlocked milestoned demilestoned field_added field_removed typed untyped status_changed
label|A label is created or changed.|types|created edited deleted
merge_group|A pull request joins the merge queue.|types branches branches-ignore|checks_requested
milestone|A milestone is created or changed.|types|created closed opened edited deleted
page_build|The branch behind GitHub Pages gets a push.||
project|A classic project changes.|types|created closed reopened edited deleted
project_card|A card of a classic project changes.|types|created moved converted edited deleted
project_column|A column of a classic project changes.|types|created updated moved deleted
public|The repository becomes public.||
pull_request|A pull request changes. Without \`types\`: when it is opened or reopened, or gets new commits.|types branches branches-ignore paths paths-ignore|assigned unassigned labeled unlabeled opened edited closed reopened synchronize converted_to_draft locked unlocked enqueued dequeued milestoned demilestoned ready_for_review review_requested review_request_removed auto_merge_enabled auto_merge_disabled stacked
pull_request_review|A review of a pull request is submitted or changed.|types|submitted edited dismissed
pull_request_review_comment|A comment on the diff of a pull request is created or changed.|types|created edited deleted
pull_request_target|Like \`pull_request\`, but it runs the workflow of the base repository, with its secrets and a token that can write.|types branches branches-ignore paths paths-ignore|assigned unassigned labeled unlabeled opened edited closed reopened synchronize converted_to_draft locked unlocked enqueued dequeued milestoned demilestoned ready_for_review review_requested review_request_removed auto_merge_enabled auto_merge_disabled stacked
push|Commits or tags are pushed.|branches branches-ignore tags tags-ignore paths paths-ignore|
registry_package|A package is published or updated.|types|published updated
release|A release is created or changed.|types|published unpublished created edited deleted prereleased released
repository_dispatch|A program calls the API of GitHub to start the workflow.|types|
schedule|At fixed times, on the default branch.||
status|A commit gets a new status.||
watch|Someone stars the repository.|types|started
workflow_call|Another workflow uses this one as a reusable workflow.|inputs secrets outputs|
workflow_dispatch|Someone starts the workflow by hand, with the button, \`gh workflow run\` or the API.|inputs|
workflow_run|Another workflow starts or finishes.|types workflows branches branches-ignore|requested completed in_progress
`).map(([name, text, keys, types]) => [name, { text, keys: keys.split(' ').filter(Boolean), types: types.split(' ').filter(Boolean) }]));

export interface ActionInfo { name: string; major: number; text: string; inputs: Map<string, { required: boolean; text?: string }>; outputs: string[] }
const INPUT_TEXT = new Map(rows(`
actions/checkout repository|Repository to get, as \`owner/name\`. The default is this one.
actions/checkout ref|Branch, tag or commit to get. The default is the one that started the workflow.
actions/checkout token|Token for Git. The default is the token of the job.
actions/checkout persist-credentials|Leaves the token for later Git commands of the job. The default is \`true\`.
actions/checkout path|Directory for the files.
actions/checkout fetch-depth|Number of commits to get. \`0\` gets all branches and tags. The default is \`1\`.
actions/checkout fetch-tags|Also gets tags.
actions/checkout lfs|Also gets the files of Git LFS.
actions/checkout submodules|Also gets submodules: \`true\` or \`recursive\`.
actions/checkout sparse-checkout|Gets only these paths.
actions/checkout ssh-key|SSH key for Git, instead of the token.
actions/checkout clean|Removes files that Git does not know first.
actions/checkout allow-unsafe-pr-checkout|Allows the code of a fork with \`pull_request_target\` or \`workflow_run\`. That code then runs near your secrets.
actions/setup-node node-version|Version of Node.js, e.g. \`24\`, \`22.x\` or \`lts/*\`.
actions/setup-node node-version-file|File that names the version, e.g. \`.nvmrc\`.
actions/setup-node cache|Package manager whose downloads are cached: \`npm\`, \`yarn\` or \`pnpm\`.
actions/setup-node cache-dependency-path|Lock file for the cache, if it is not in the root.
actions/setup-node registry-url|Registry for the \`.npmrc\` file. Publishing needs it.
actions/setup-node check-latest|Looks for a newer version than the installed one.
actions/setup-node scope|Scope for the registry, e.g. \`@octocat\`.
actions/setup-python python-version|Version of Python. Quote it: \`3.10\` without quotes is \`3.1\`.
actions/setup-python python-version-file|File that names the version, e.g. \`.python-version\`.
actions/setup-python cache|Package manager whose downloads are cached: \`pip\`, \`pipenv\` or \`poetry\`.
actions/setup-python cache-dependency-path|File with the dependencies, for the cache.
actions/setup-python allow-prereleases|Also accepts versions before their release.
actions/setup-java distribution|Who built the JDK, e.g. \`temurin\`.
actions/setup-java java-version|Version of Java, e.g. \`21\`.
actions/setup-java java-version-file|File that names the version.
actions/setup-java cache|Build tool whose downloads are cached: \`maven\`, \`gradle\` or \`sbt\`.
actions/setup-go go-version|Version of Go, e.g. \`1.26\` in quotes, or \`stable\`.
actions/setup-go go-version-file|File that names the version, e.g. \`go.mod\`.
actions/setup-go cache|Caches modules and builds. The default is \`true\`.
actions/setup-dotnet dotnet-version|Version of the SDK, e.g. \`10.0.x\`.
actions/setup-dotnet global-json-file|The \`global.json\` that names the version.
actions/setup-dotnet cache|Caches NuGet packages. It needs a lock file.
actions/cache path|Files and directories to cache.
actions/cache key|Name of the cache. A new name makes a new cache, so put a hash of the lock file in it.
actions/cache restore-keys|Beginnings of names to try if \`key\` is not found, one per line.
actions/cache fail-on-cache-miss|Fails if the cache is not found.
actions/cache lookup-only|Only looks if the cache exists.
actions/upload-artifact name|Name of the artifact. The default is \`artifact\`. It must be unique in the run.
actions/upload-artifact path|Files, directories or patterns to save.
actions/upload-artifact if-no-files-found|What to do without files: \`warn\`, \`error\` or \`ignore\`.
actions/upload-artifact retention-days|Days until the artifact is deleted.
actions/upload-artifact compression-level|Compression from \`0\` to \`9\`.
actions/upload-artifact overwrite|Replaces an artifact with the same name.
actions/upload-artifact include-hidden-files|Also saves files that begin with a dot.
actions/download-artifact name|Artifact to get. Without it, all are downloaded.
actions/download-artifact path|Directory for the files.
actions/download-artifact pattern|Gets all artifacts whose names match.
actions/download-artifact merge-multiple|Puts several artifacts into one directory.
actions/download-artifact run-id|Run that has the artifact, if it is another run.
actions/download-artifact github-token|Token to read artifacts of other runs or repositories.
actions/github-script script|The JavaScript code. \`github\`, \`context\` and \`core\` are ready to use.
actions/github-script github-token|Token for the client.
actions/github-script result-encoding|Form of the output \`result\`: \`string\` or \`json\`.
actions/configure-pages enablement|Turns GitHub Pages on, if it is off.
actions/upload-pages-artifact path|Directory with the finished site.
docker/build-push-action context|Directory for the build.
docker/build-push-action file|Path of the Dockerfile.
docker/build-push-action push|Pushes the image to the registry.
docker/build-push-action load|Makes the image available for \`docker\` in this job.
docker/build-push-action tags|Names of the image.
docker/build-push-action labels|Metadata of the image.
docker/build-push-action platforms|Processors to build for, e.g. \`linux/amd64,linux/arm64\`.
docker/build-push-action build-args|Values for \`ARG\`. They stay visible in the image, so do not pass secrets.
docker/build-push-action target|Stage to build.
docker/build-push-action cache-from|Where to read the cache, e.g. \`type=gha\`.
docker/build-push-action cache-to|Where to write the cache, e.g. \`type=gha,mode=max\`.
docker/build-push-action secrets|Secrets for the build. They do not stay in the image.
docker/login-action registry|Address of the registry, e.g. \`ghcr.io\`. The default is Docker Hub.
docker/login-action username|User for the registry.
docker/login-action password|Password or token. Take it from a secret.
docker/metadata-action images|Names of the image without tags.
docker/metadata-action tags|Rules for the tags.
docker/setup-qemu-action platforms|Processors to install, e.g. \`arm64\`.
softprops/action-gh-release files|Files to attach.
softprops/action-gh-release tag_name|Tag of the release.
softprops/action-gh-release name|Title of the release.
softprops/action-gh-release body|Text of the release.
softprops/action-gh-release draft|Keeps the release as a draft.
softprops/action-gh-release prerelease|Marks it as a version before the release.
softprops/action-gh-release generate_release_notes|Lets GitHub write the notes.
pnpm/action-setup version|Version of pnpm. It is not needed if \`package.json\` has \`packageManager\`.
pnpm/action-setup run_install|Runs \`pnpm install\` afterwards.
codecov/codecov-action token|Upload token of Codecov.
codecov/codecov-action files|Coverage files.
codecov/codecov-action fail_ci_if_error|Fails the step if the upload fails.
aws-actions/configure-aws-credentials role-to-assume|IAM role. With \`id-token: write\` it works without stored keys.
aws-actions/configure-aws-credentials aws-region|AWS region.
aws-actions/configure-aws-credentials aws-access-key-id|Access key. A role with \`id-token: write\` is safer.
aws-actions/configure-aws-credentials aws-secret-access-key|Secret part of the access key. A role with \`id-token: write\` is safer.
golangci/golangci-lint-action version|Version of golangci-lint.
golangci/golangci-lint-action args|Options for golangci-lint.
astral-sh/setup-uv version|Version of uv.
astral-sh/setup-uv python-version|Version of Python.
astral-sh/setup-uv enable-cache|Caches downloads.
dorny/paths-filter filters|Groups of paths. Each group becomes an output.
ruby/setup-ruby ruby-version|Version of Ruby.
ruby/setup-ruby bundler-cache|Runs \`bundle install\` and caches the gems.
shivammathur/setup-php php-version|Version of PHP.
shivammathur/setup-php extensions|PHP extensions, with commas.
shivammathur/setup-php tools|Tools such as \`composer\` or \`phpstan\`, with commas.
shivammathur/setup-php coverage|Coverage driver: \`xdebug\`, \`pcov\` or \`none\`.
shivammathur/setup-php ini-values|Settings for \`php.ini\`.
dtolnay/rust-toolchain toolchain|Toolchain, e.g. \`stable\`. Usually the part after \`@\` names it.
dtolnay/rust-toolchain components|More components, e.g. \`clippy, rustfmt\`.
dtolnay/rust-toolchain targets|More targets to build for.
`).map(([k, t]) => [k, t]));
/** action | newest major version | meaning | inputs (`!` means required) | outputs */
export const ACTIONS = new Map<string, ActionInfo>(rows(`
actions/checkout|7|Gets the files of the repository.|repository ref token ssh-key ssh-known-hosts ssh-strict ssh-user persist-credentials path clean filter sparse-checkout sparse-checkout-cone-mode fetch-depth fetch-tags show-progress lfs submodules set-safe-directory github-server-url allow-unsafe-pr-checkout|ref commit
actions/setup-node|7|Installs Node.js and can cache the packages of npm, Yarn or pnpm.|node-version node-version-file architecture check-latest allow-alpha registry-url scope token cache package-manager-cache cache-dependency-path mirror mirror-token force-mirror|cache-hit cache-primary-key cache-matched-key node-version
actions/setup-python|7|Installs Python and can cache packages.|python-version python-version-file cache architecture check-latest token mirror mirror-token cache-dependency-path update-environment allow-prereleases freethreaded pip-version|python-version cache-hit python-path
actions/setup-java|6|Installs a JDK and can cache the packages of Maven, Gradle or sbt.|java-version java-version-file distribution java-package architecture jdk-file jdkFile check-latest force-download set-default verify-signature verify-signature-public-key server-id server-username-env-var server-username server-password-env-var server-password mvn-server-credentials mvn-server-repository-origins mvn-repositories mvn-plugin-repositories mvn-mirrors mvn-repositories-include-central mvn-repositories-prioritize-central settings-path overwrite-settings gpg-private-key gpg-passphrase-env-var gpg-passphrase cache cache-jdk cache-dependency-path cache-path cache-read-only job-status token mvn-toolchain-id mvn-toolchain-vendor show-download-progress problem-matcher|distribution version path cache-hit cache-primary-key
actions/setup-go|7|Installs Go and caches modules.|go-version go-version-file go-version-file-latest-patch check-latest token cache cache-dependency-path architecture go-download-base-url|go-version cache-hit GOPATH GOBIN go-bin-path GOROOT GOCACHE GOMODCACHE GOOS GOARCH GOTOOLDIR
actions/setup-dotnet|6|Installs the .NET SDK.|dotnet-version dotnet-runtime dotnet-quality dotnet-channel skip-lts-prepass global-json-file source-url owner config-file cache cache-dependency-path workloads architecture check-latest|cache-hit dotnet-version
actions/cache|6|Restores files from an earlier run, and saves them at the end of the job.|path! key! restore-keys upload-chunk-size enableCrossOsArchive fail-on-cache-miss lookup-only save-always|cache-hit
actions/upload-artifact|7|Saves files of this run, for later jobs or for download.|name path! if-no-files-found retention-days compression-level overwrite include-hidden-files archive|artifact-id artifact-url artifact-digest
actions/download-artifact|8|Gets files that a job saved with \`upload-artifact\`.|name artifact-ids path pattern merge-multiple github-token repository run-id skip-decompress digest-mismatch|download-path
actions/configure-pages|6|Prepares GitHub Pages and reads its settings.|static_site_generator generator_config_file token enablement|base_url origin host base_path
actions/upload-pages-artifact|5|Packs a directory for GitHub Pages.|name path retention-days include-hidden-files|artifact_id
actions/deploy-pages|5|Publishes the packed site on GitHub Pages.|token timeout error_count reporting_interval artifact_name preview|page_url
actions/github-script|9|Runs JavaScript with a ready client for the API of GitHub.|script! github-token debug user-agent previews result-encoding retries retry-exempt-status-codes base-url|result
actions/create-github-app-token|3|Creates a short-lived token of a GitHub App.|client-id app-id private-key owner repositories enterprise skip-token-revoke github-api-url permission-actions permission-administration permission-artifact-metadata permission-attestations permission-checks permission-code-quality permission-codespaces permission-contents permission-custom-properties-for-organizations permission-dependabot-secrets permission-deployments permission-discussions permission-email-addresses permission-enterprise-custom-properties-for-organizations permission-environments permission-followers permission-git-ssh-keys permission-gpg-keys permission-interaction-limits permission-issues permission-members permission-merge-queues permission-metadata permission-organization-administration permission-organization-announcement-banners permission-organization-copilot-agent-settings permission-organization-copilot-seat-management permission-organization-custom-org-roles permission-organization-custom-properties permission-organization-custom-roles permission-organization-events permission-organization-external-properties-for-repos permission-organization-hooks permission-organization-packages permission-organization-personal-access-token-requests permission-organization-personal-access-tokens permission-organization-plan permission-organization-projects permission-organization-secrets permission-organization-self-hosted-runners permission-organization-user-blocking permission-packages permission-pages permission-profile permission-pull-requests permission-repository-custom-properties permission-repository-hooks permission-repository-projects permission-secret-scanning-alerts permission-secrets permission-security-events permission-single-file permission-starring permission-statuses permission-vulnerability-alerts permission-workflows|token installation-id app-slug
actions/attest-build-provenance|4|Records signed proof of how a file was built.|subject-path subject-digest subject-name subject-checksums predicate-type predicate predicate-path push-to-registry create-storage-record show-summary github-token|bundle-path attestation-id attestation-url storage-record-ids
actions/stale|11|Marks and closes old issues and pull requests.|repo-token stale-issue-message stale-pr-message close-issue-message close-pr-message days-before-stale days-before-issue-stale days-before-pr-stale days-before-close days-before-issue-close days-before-pr-close stale-issue-label close-issue-label exempt-issue-labels close-issue-reason stale-pr-label close-pr-label exempt-pr-labels exempt-milestones exempt-issue-milestones exempt-pr-milestones exempt-all-milestones exempt-all-issue-milestones exempt-all-pr-milestones only-labels any-of-labels any-of-issue-labels any-of-pr-labels only-issue-labels only-pr-labels operations-per-run remove-stale-when-updated remove-issue-stale-when-updated remove-pr-stale-when-updated debug-only ascending sort-by delete-branch start-date exempt-assignees exempt-issue-assignees exempt-pr-assignees exempt-all-assignees exempt-all-issue-assignees exempt-all-pr-assignees exempt-draft-pr enable-statistics labels-to-add-when-unstale labels-to-remove-when-stale labels-to-remove-when-unstale ignore-updates ignore-issue-updates ignore-pr-updates include-only-assigned exempt-issue-types only-issue-types|closed-issues-prs staled-issues-prs
actions/labeler|7|Adds labels to pull requests by the files they change.|repo-token configuration-path sync-labels dot pr-number|new-labels all-labels
docker/build-push-action|7|Builds a container image with Buildx and can push it.|add-hosts allow annotations attests build-args build-contexts builder cache-from cache-to call cgroup-parent context file labels load network no-cache no-cache-filters outputs platforms provenance pull push sbom secrets secret-envs secret-files shm-size ssh tags target ulimit github-token|imageid digest metadata
docker/login-action|4|Logs in to a container registry.|registry username password ecr scope logout registry-auth|
docker/setup-buildx-action|4|Prepares Docker Buildx.|version driver driver-opts buildkitd-flags buildkitd-config buildkitd-config-inline use name endpoint platforms append keep-state cache-binary cleanup|name driver platforms nodes endpoint status flags
docker/setup-qemu-action|4|Installs QEMU, to build images for other processors.|image platforms reset cache-image|platforms
docker/metadata-action|6|Makes tags and labels for an image from the Git data.|context images tags flavor labels annotations sep-tags sep-labels sep-annotations bake-target github-token|version tags tag-names labels annotations json bake-file-tags bake-file-labels bake-file-annotations bake-file
softprops/action-gh-release|3|Creates or updates a release on GitHub.|body body_path name tag_name draft prerelease preserve_order files working_directory overwrite_files fail_on_unmatched_files repository token target_commitish discussion_category_name generate_release_notes previous_tag append_body make_latest|url id created tag_name upload_url body assets
pnpm/action-setup|6|Installs pnpm.|version dest run_install cache cache_dependency_path package_json_file standalone|dest bin_dest
codecov/codecov-action|7|Sends test coverage to Codecov.|base_sha binary cleanup codecov_yml_path commit_parent directory disable_file_fixes disable_search disable_safe_directory disable_telem dry_run env_vars exclude fail_ci_if_error files flags force git_service gcov_args gcov_executable gcov_ignore gcov_include handle_no_reports_found job_code name network_filter network_prefix os override_branch override_build override_build_url override_commit override_pr plugins recurse_submodules report_code report_type root_dir run_command skip_validation slug swift_project token url use_legacy_upload_endpoint use_oidc use_pypi verbose version working-directory|
aws-actions/configure-aws-credentials|6|Logs in to AWS for the next steps.|aws-region! aws-profile overwrite-aws-profile role-to-assume aws-access-key-id aws-secret-access-key aws-session-token web-identity-token-file role-chaining audience http-proxy no-proxy mask-aws-account-id role-duration-seconds role-external-id role-session-name role-skip-session-tagging transitive-tag-keys inline-session-policy managed-session-policies output-credentials output-env-credentials unset-current-credentials disable-retry retry-max-attempts special-characters-workaround use-existing-credentials allowed-account-ids force-skip-oidc action-timeout-s custom-tags sts-endpoint translate-env-variables aws-client-timeout-ms|aws-account-id aws-access-key-id aws-secret-access-key aws-session-token aws-expiration
golangci/golangci-lint-action|10|Runs golangci-lint for Go code.|version version-file install-mode install-only working-directory github-token verify only-new-issues args skip-cache skip-save-cache cache-invalidation-interval problem-matchers debug experimental|
peter-evans/create-pull-request|8|Commits changed files to a branch and opens a pull request.|token branch-token path add-paths commit-message committer author signoff branch delete-branch branch-suffix base push-to-fork sign-commits title body body-path labels assignees reviewers team-reviewers milestone draft maintainer-can-modify|pull-request-number pull-request-url pull-request-operation pull-request-head-sha pull-request-branch
astral-sh/setup-uv|10|Installs uv for Python.|version version-file python-version python-arch activate-environment venv-path no-project working-directory checksum require-checksums github-token enable-cache cache-dependency-glob restore-cache save-cache cache-suffix cache-local-path prune-cache cache-python ignore-nothing-to-cache ignore-empty-workdir tool-dir tool-bin-dir manifest-file download-from-astral-mirror add-problem-matchers quiet resolution-strategy|uv-version uv-path uvx-path cache-hit cache-key venv python-version python-runtime-id python-cache-hit
dorny/paths-filter|4|Finds out which groups of files changed.|token working-directory ref base filters! list-files initial-fetch-depth predicate-quantifier|changes
ruby/setup-ruby|1|Installs Ruby and can install gems.|ruby-version rubygems bundler bundler-cache working-directory cache-version self-hosted windows-toolchain token|ruby-prefix
shivammathur/setup-php|2|Installs PHP with extensions and tools.|php-version php-version-file extensions ini-file ini-values coverage tools github-token|php-version
dtolnay/rust-toolchain|1|Installs a Rust toolchain.|toolchain targets target components|cachekey name
Swatinem/rust-cache|2|Caches the builds of Cargo.|prefix-key shared-key key add-job-id-key add-rust-environment-hash-key env-vars workspaces cache-directories cache-targets cache-on-failure cache-all-crates cache-workspace-crates save-if cache-provider cache-bin lookup-only cmd-format|cache-hit
oven-sh/setup-bun|2|Installs Bun.|bun-version bun-version-file bun-download-url registries registry-url scope no-cache token|bun-version bun-revision bun-path bun-download-url cache-hit
azure/login|3|Logs in to Azure.|creds client-id tenant-id subscription-id enable-AzPSSession environment allow-no-subscriptions audience auth-type max-context-population mask-client-id|
google-github-actions/auth|3|Logs in to Google Cloud.|project_id workload_identity_provider service_account audience credentials_json create_credentials_file export_environment_variables token_format delegates universe request_reason cleanup_credentials access_token_lifetime access_token_scopes access_token_subject id_token_audience id_token_include_email|project_id credentials_file_path auth_token access_token id_token
denoland/setup-deno|2|Installs Deno.|deno-version deno-version-file deno-binary-name cache cache-hash|cache-hit deno-version release-channel
peaceiris/actions-gh-pages|4|Pushes a directory to the branch of GitHub Pages.|deploy_key github_token personal_token publish_branch publish_dir destination_dir external_repository allow_empty_commit keep_files force_orphan user_name user_email commit_message full_commit_message tag_name tag_message enable_jekyll disable_nojekyll cname exclude_assets|
`).map(([name, major, text, inputs, outputs]) => [name.toLowerCase(), {
  name, major: Number(major), text, outputs: outputs.split(' ').filter(Boolean),
  inputs: new Map(inputs.split(' ').filter(Boolean).map(i => { const n = i.replace('!', ''); return [n, { required: i.endsWith('!'), text: INPUT_TEXT.get(`${name} ${n}`) }]; })),
}]));

/** Names of permissions: what they are about, and the levels besides `none`. */
export const PERMISSIONS: Record<string, [string, string]> = {
  actions: ['Workflow runs and artifacts', 'read write'], 'artifact-metadata': ['Records about build artifacts', 'read write'], attestations: ['Signed proofs of builds', 'read write'], checks: ['Checks of commits', 'read write'], 'code-quality': ['Data about code quality', 'read write'],
  contents: ['Files, commits, branches and releases of the repository', 'read write'], 'copilot-requests': ['Requests to GitHub Copilot', 'write'], deployments: ['Deployments', 'read write'], discussions: ['Discussions', 'read write'], drives: ['Storage of GitHub Drives', 'read write'],
  'id-token': ['An OpenID Connect token, to log in to a cloud without stored keys', 'write'], issues: ['Issues, with their comments and labels', 'read write'], models: ['AI models of GitHub Models', 'read'], packages: ['Packages and container images', 'read write'], pages: ['GitHub Pages', 'read write'],
  'pull-requests': ['Pull requests, with their comments and labels', 'read write'], 'repository-projects': ['Classic projects of the repository', 'read write'], 'security-events': ['Alerts of code scanning', 'read write'], statuses: ['Statuses of commits', 'read write'], 'vulnerability-alerts': ['Alerts of Dependabot', 'read'],
};

/** Properties of the contexts. A context that is not listed has names chosen by the author. */
export const CONTEXTS: Record<string, { text: string; props?: Record<string, string> }> = {
  github: { text: 'Information about this run and the event that started it.', props: {
    action: 'Name of the running action, or the `id` of the step.', action_path: 'Directory of the composite action.', action_ref: 'Version of the running action.', action_repository: 'Repository of the running action.', action_status: 'Result of the composite action so far.', actor: 'User who started the first run.', actor_id: 'Number of the user who started the first run.', api_url: 'Address of the REST API.',
    base_ref: 'Branch that the pull request goes into. Only for pull requests.', env: 'File that sets environment variables for later steps.', event: 'All data of the event.', event_name: 'Name of the event.', event_path: 'File with the data of the event.', graphql_url: 'Address of the GraphQL API.', head_ref: 'Branch that the pull request comes from. Only for pull requests.', job: 'ID of this job.', path: 'File that adds directories to `PATH`.',
    ref: 'Full name of the branch or tag, e.g. `refs/heads/main`. For pull requests, it is the merge branch.', ref_name: 'Short name of the branch or tag, e.g. `main`.', ref_protected: 'Whether the branch or tag is protected.', ref_type: '`branch` or `tag`.', repository: 'Repository as `owner/name`.', repository_id: 'Number of the repository.', repository_owner: 'Owner of the repository.', repository_owner_id: 'Number of the owner.', repositoryUrl: 'Git address of the repository.', retention_days: 'Days that logs and artifacts are kept.',
    run_id: 'Unique number of the run. It stays the same in a re-run.', run_number: 'Counts the runs of this workflow from 1.', run_attempt: 'Counts the attempts of this run from 1.', secret_source: 'Where the secrets come from.', server_url: 'Address of GitHub.', sha: 'Commit that started the workflow.', token: 'Token of this job, the same as `secrets.GITHUB_TOKEN`.', triggering_actor: 'User who started this attempt.', workflow: 'Name of the workflow.', workflow_ref: 'File and ref of the workflow.', workflow_sha: 'Commit of the workflow file.', workspace: 'Working directory of the job.',
  } },
  env: { text: 'Variables that `env` sets in the workflow, the job or the step.' },
  vars: { text: 'Configuration variables from the settings of the repository, organization or environment.' },
  secrets: { text: 'Secrets from the settings. GitHub hides their values in logs.' },
  inputs: { text: 'Inputs of a workflow that is started by hand or by another workflow, or inputs of an action.' },
  matrix: { text: 'Values of the matrix for this job.' },
  needs: { text: 'Results and outputs of the jobs in `needs`.' },
  steps: { text: 'Results and outputs of earlier steps with an `id`.' },
  jobs: { text: 'Outputs of the jobs of a reusable workflow.' },
  job: { text: 'Information about this job.', props: { container: 'The container of the job.', services: 'The service containers.', status: 'Result so far: `success`, `failure` or `cancelled`.', check_run_id: 'Number of the check of this job.', workflow_file_path: 'File of the workflow with this job.', workflow_ref: 'File and ref of the workflow with this job.', workflow_repository: 'Repository of the workflow with this job.', workflow_sha: 'Commit of the workflow with this job.' } },
  runner: { text: 'Information about the machine.', props: { name: 'Name of the runner.', os: 'Operating system: `Linux`, `Windows` or `macOS`.', arch: 'Processor: `X86`, `X64`, `ARM` or `ARM64`.', temp: 'Directory for temporary files. It is emptied for each job.', tool_cache: 'Directory with installed tools.', debug: '`1` if debug logs are on.', environment: '`github-hosted` or `self-hosted`.', workspace: 'Working directory of the runner.' } },
  strategy: { text: 'Information about the matrix.', props: { 'fail-fast': 'Whether a failed job stops the others.', 'job-index': 'Number of this job, from 0.', 'job-total': 'How many jobs the matrix makes.', 'max-parallel': 'How many jobs can run at once.' } },
};

/** Functions: meaning, fewest and most arguments. */
export const FUNCTIONS: Record<string, [string, number, number]> = {
  contains: ['True if the text or list contains the value. Capital letters do not matter.', 2, 2], startswith: ['True if the text begins with the value. Capital letters do not matter.', 2, 2], endswith: ['True if the text ends with the value. Capital letters do not matter.', 2, 2],
  format: ['Puts values into the places `{0}`, `{1}` and so on.', 1, 255], join: ['Joins a list to one text, with a comma or the given separator.', 1, 2], tojson: ['Writes the value as JSON.', 1, 1], fromjson: ['Reads JSON text. It can make a matrix, a number or a boolean.', 1, 1],
  hashfiles: ['One hash for all matching files. It changes when a file changes, which fits cache keys.', 1, 255], case: ['Gives the value after the first condition that is true, or else the last value.', 3, 255],
  success: ['True if everything before succeeded. This is the default.', 0, 255], failure: ['True if something before failed.', 0, 255], cancelled: ['True if the run was cancelled.', 0, 0], always: ['Always true, even after a cancelled run. For cleaning up, `!cancelled()` is often better.', 0, 0],
};

/** Labels of the machines of GitHub. */
export const RUNNERS: Record<string, string> = {
  'ubuntu-latest': 'Linux machine of GitHub with the newest stable Ubuntu image, 26.04 in December 2026.', 'ubuntu-slim': 'Small Linux container of GitHub with one processor.', 'ubuntu-26.04': 'Linux machine of GitHub with Ubuntu 26.04.', 'ubuntu-24.04': 'Linux machine of GitHub with Ubuntu 24.04.', 'ubuntu-22.04': 'Linux machine of GitHub with Ubuntu 22.04. GitHub is phasing it out.',
  'ubuntu-26.04-arm': 'Linux machine of GitHub with Ubuntu 26.04 on ARM.', 'ubuntu-24.04-arm': 'Linux machine of GitHub with Ubuntu 24.04 on ARM.', 'ubuntu-22.04-arm': 'Linux machine of GitHub with Ubuntu 22.04 on ARM. GitHub is phasing it out.',
  'windows-latest': 'Windows machine of GitHub, Server 2025 in December 2026.', 'windows-2025': 'Windows machine of GitHub with Server 2025.', 'windows-2025-vs2026': 'Windows machine of GitHub with Server 2025 and Visual Studio 2026.', 'windows-2022': 'Windows machine of GitHub with Server 2022.', 'windows-11-arm': 'Windows 11 machine of GitHub on ARM.', 'windows-11-vs2026-arm': 'Windows 11 machine of GitHub on ARM with Visual Studio 2026.',
  'macos-latest': 'macOS machine of GitHub on Apple silicon, macOS 26 in December 2026.', 'macos-26': 'macOS 26 machine of GitHub on Apple silicon.', 'macos-15': 'macOS 15 machine of GitHub on Apple silicon.', 'macos-26-intel': 'macOS 26 machine of GitHub on Intel.', 'macos-15-intel': 'macOS 15 machine of GitHub on Intel.', 'xcode-27': 'macOS machine of GitHub with Xcode 27.',
  'self-hosted': 'Your own machine, not one of GitHub.', linux: 'Label of self-hosted runners with Linux.', windows: 'Label of self-hosted runners with Windows.', macos: 'Label of self-hosted runners with macOS.', x64: 'Label of self-hosted runners with an x64 processor.', arm: 'Label of self-hosted runners with an ARM processor.', arm64: 'Label of self-hosted runners with an ARM64 processor.',
};
/** Images that GitHub has removed. */
export const RETIRED = /^(ubuntu-(16|18|20)\.04|windows-(2016|2019)|macos-(10\.15|11|12|13|14))(-large|-xlarge)?$/;

export const SHELLS: Record<string, string> = {
  bash: 'Bash. It stops at the first command that fails, also inside a pipe.', sh: 'POSIX shell. It stops at the first command that fails.', pwsh: 'PowerShell 7 and later.', powershell: 'Windows PowerShell 5.1.', cmd: 'Command Prompt of Windows.', python: 'Runs the text as a Python program.',
};

/**
 * Keys by level: `name>Level:check meaning`. `*` stands for names that the author chooses.
 * The check says how to read the value.
 */
export const LEVELS = `
# Workflow
name Name of the workflow in the Actions tab.
description Description of the workflow.
run-name:text Title of each run.
on>On:event Events that start the workflow.
permissions>Permissions:permissions What the token of the jobs may do. Everything that is not listed is \`none\`.
env>Env Environment variables for all jobs.
defaults>Defaults Default settings for all jobs.
concurrency>Concurrency:text Only one run with the same group at a time.
cache-mode:cachemode How the jobs may use the cache.
jobs>Jobs The jobs. They run at the same time, unless \`needs\` puts them in order.
# Schedule
cron:cron When to run: minute, hour, day, month and weekday.
timezone:text Time zone of the schedule, e.g. \`Europe/Berlin\`. The default is UTC.
# Dispatch
inputs>Inputs Values to enter when the workflow is started.
# Call
inputs>CallInputs Values that the calling workflow passes with \`with\`.
secrets>CallSecrets Secrets that the calling workflow passes.
outputs>CallOutputs Values that the calling workflow gets back.
# Inputs
*>Input Input: \`inputs\` gives its value.
# Input
description:text Text shown for the input.
required:bool Whether a value must be given.
default:text Value if none is given.
type:inputtype Type of the input.
options:list Choices for the type \`choice\`.
# CallInputs
*>CallInput Input: \`inputs\` gives its value.
# CallInput
description:text Text about the input.
required:bool Whether the caller must pass a value.
default:text Value if none is passed.
type:calltype Type of the input: \`string\`, \`boolean\` or \`number\`.
# CallSecrets
*>CallSecret Secret that the caller passes.
# CallSecret
description:text Text about the secret.
required:bool Whether the caller must pass it.
# CallOutputs
*>Output Output for the calling workflow.
# Output
description:text Text about the output.
value:text Where the value comes from.
# Env
*:text Environment variable.
# Defaults
run>DefaultsRun Settings for all \`run\` steps.
# DefaultsRun
shell:shell Shell for \`run\`.
working-directory:text Directory for \`run\`.
# Concurrency
group:text Name of the group.
cancel-in-progress:bool Also stops a run of the group that is in progress.
queue:queue How many runs of the group can wait.
# Jobs
*>Job Job.
# Job
name:text Name shown for the job.
needs:needs Jobs that must succeed first.
if:if Runs the job only if this is true.
runs-on>RunsOn:runner Machine for the job.
strategy>Strategy Makes several jobs from one.
steps>Steps The steps, one after the other on the same machine.
env>Env Environment variables for this job.
environment>Environment:text Environment for a deployment. Its rules can ask for an approval.
permissions>Permissions:permissions What the token of this job may do. Everything that is not listed is \`none\`.
concurrency>Concurrency:text Only one job with the same group at a time.
outputs>Outputs Values for the jobs that need this one.
defaults>Defaults Default settings for this job.
timeout-minutes:number Stops the job after this time. The default is 360 minutes.
cancel-timeout-minutes:number Time that the job gets to stop after a cancellation.
continue-on-error:bool The run does not fail if this job fails.
container>Container:text Container in which the steps run.
services>Services Containers that run next to the job, e.g. a database.
snapshot>Snapshot:text Makes a custom runner image from the job.
cache-mode:cachemode How this job may use the cache.
uses:workflow Reusable workflow that does the work of this job.
with>CallWith Inputs for the reusable workflow.
secrets>PassSecrets:secrets Secrets for the reusable workflow.
# Outputs
*:text Output of the job.
# CallWith
*:text Input for the reusable workflow.
# PassSecrets
*:text Secret for the reusable workflow.
# RunsOn
group:text Group of runners.
labels:runner Labels that the runner must have.
# Strategy
matrix>Matrix:text One job for each combination of these values.
fail-fast:bool Stops all jobs of the matrix when one fails. The default is \`true\`.
max-parallel:number How many jobs can run at once.
# Environment
name:text Name of the environment.
url:text Address shown with the deployment.
deployment:bool Whether to create a deployment.
# Snapshot
image-name:text Name of the custom image.
version:text Version of the custom image.
if:if Makes the image only if this is true.
# Container
image:text Image of the container.
credentials>Credentials Login for the registry.
env>Env Environment variables in the container.
ports:list Ports of the container.
volumes:list Volumes of the container.
options:text More options for \`docker create\`.
# Services
*>Service:text Service: also its host name for a job in a container. Otherwise use \`localhost\` and the port.
# Service
image:text Image of the service.
credentials>Credentials Login for the registry.
env>Env Environment variables of the service.
ports:list Ports, as \`machine:container\`.
volumes:list Volumes of the service.
options:text More options for \`docker create\`, e.g. for a health check.
entrypoint:text Replaces the entrypoint of the image.
command:text Replaces the command of the image.
# Credentials
username:text User for the registry.
password:text Password for the registry. Take it from a secret.
# Step
name:text Name shown for the step.
id:id Name for the \`steps\` context.
if:if Runs the step only if this is true.
uses:uses Action to run.
with>With Inputs for the action.
run:run Commands to run.
shell:shell Shell for the commands.
working-directory:text Directory for the commands.
env>Env Environment variables for this step.
continue-on-error:bool The job goes on if this step fails.
timeout-minutes:number Stops the step after this time.
background:bool Starts the step and goes on without waiting for it.
wait:stepref Waits for these background steps.
wait-all:bool Waits for all background steps.
cancel:stepref Stops this background step.
parallel>Steps Runs these steps at the same time and waits for all.
# Action
name:text Name of the action.
description:text What the action does.
author:text Author of the action.
inputs>ActionInputs Values that a workflow passes with \`with\`.
outputs>ActionOutputs Values that later steps can read.
runs>Runs How the action runs.
branding>Branding Icon in the GitHub Marketplace.
# ActionInputs
*>ActionInput Input of the action.
# ActionInput
description:text Text about the input.
required:bool Whether a value should be given. GitHub does not check it.
default:text Value if none is given.
deprecationMessage:text Warning for workflows that still use this input.
# ActionOutputs
*>Output Output of the action.
# Runs
using:using What runs the action.
main:text File to run.
pre:text File to run at the start of the job.
pre-if:if When to run \`pre\`.
post:text File to run at the end of the job.
post-if:if When to run \`post\`.
steps>Steps The steps of the composite action.
image:text Image, or \`Dockerfile\` to build it.
entrypoint:text Replaces the entrypoint of the image.
pre-entrypoint:text Script to run before the entrypoint.
post-entrypoint:text Script to run after the entrypoint.
args:list Arguments for the container.
env>Env Environment variables in the container.
# Branding
icon:text Name of a Feather icon.
color:color Colour behind the icon.
`;
