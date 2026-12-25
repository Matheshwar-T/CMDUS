# CMDUS — Command Understanding System

**Every Command. Every Argument. Explained.** · *Understand before you execute.*

CMDUS is an open-source, privacy-first, offline-capable web app. Paste a shell command and see each part (program, subcommand, flag, value, path, operator, variable, substitution) highlighted and explained. It also includes a browsable command library, cheat sheets, a developer toolbox and a local workspace.

- **Nothing is executed.** Commands are parsed as text. They are never run, evaluated or interpolated.
- **Nothing leaves your device.** There is no telemetry, no analytics, no AI service and no third-party request.
- **Nothing is invented.** Components that CMDUS cannot document are labelled *unknown* or *inferred*. They are never given a made-up meaning.

## Features

| Area | What it does |
| --- | --- |
| Explainer | Bash/POSIX/Zsh, PowerShell, Windows CMD (with batch files) and SQL parsers. Every node maps to its exact source range, with highlighting both ways (token to card, card to token) and SVG connectors. It detects the environment, flags risks (file modification, data loss, network, elevated, privacy), reports syntax diagnostics, detects secrets and narrates pipes and `&&`/`\|\|`. |
| Library | 7,729 command pages (7,553 unique names) and 33,731 examples imported from tldr-pages, across 9 platforms. 78 categories: the 30 Linux Command Library categories plus 48 more, including GitHub Actions, GitHub CLI, Markdown & Docs, Go, Python, Django, Flask, PHP, Ruby, Perl, Java, Kotlin, Swift, C, C++, Arduino & Microcontrollers, Rust, C# & .NET, Dart & Flutter, JavaScript & Node.js, TypeScript, React, Vue, Nix, Lua, Selenium, HTML, CSS & Styling and YAML & TOML. |
| Curated knowledge | 465 commands with option-level specs: 27,062 options and 3,084 subcommands (including `systemctl`, `journalctl`, `systemd-analyze`, `systemd-run`, `loginctl`, `resolvectl` and other programs of systemd, `curl` with all its options, `chmod`, `chown`, `chgrp`, `umask`, `stat`, `setfacl`, `chattr` and `setcap`, `tmux` with all its commands, `ssh`, `scp`, `sftp`, `sshd`, `ssh-keygen` and the other programs of OpenSSH, `sshfs`, `mosh`, `autossh` and `sshpass`, `nc`, `ncat`, `socat`, `ss`, `netstat` and `lsof`, `openssl` with all its commands, the `grep` family with `zgrep`, `xzgrep`, `zipgrep`, `ugrep`, `ngrep`, `pgrep` and `pkill`, `git` with all its commands, `act`, `actionlint`, `gh` with all its commands, `vim`, `nvim`, `gvim`, `vimdiff`, `ex`, `vimtutor` and `xxd`, the search tools `grep`, `sed`, `rg`, `ag`, `ack`, `pcre2grep`, `sd`, `fd`, `grex`, `rga`, `pdfgrep` and `Select-String`, `lua`, `luac`, `luajit`, `luarocks`, `busted`, `luacheck`, `stylua`, `selene`, `lua-language-server` and `love`, 30 commands of Nix and NixOS, such as `nix`, `nix-shell`, `nixos-rebuild`, `home-manager` and `nh`, about 120 commands of Windows CMD, such as `robocopy`, `icacls`, `schtasks`, `sc`, `net`, `netsh`, `reg` and `powercfg`, `create-vue`, `vue`, `vue-cli-service`, `vue-tsc` and `nuxt`, `flask`, `gunicorn` and `waitress-serve`, `arduino-cli`, `pio`, `avrdude` and `esptool`, `tsc`, `tsx`, `ts-node`, `tsup` and `typedoc`, `perl`, `prove`, `cpan`, `cpanm`, `carton`, `perldoc`, `perltidy`, `perlcritic`, `plackup` and `perlbrew`, `django-admin` and `manage.py`, `selenium-server`, `chromedriver`, `geckodriver`, `ruby`, `irb`, `gem`, `bundle`, `rake`, `rails`, `rspec`, `rubocop` and `rbenv`, `vite`, `next`, `create-next-app`, `react-router`, `vitest` and `shadcn` for React, `kubectl`, `helm`, `minikube` and `kind`, `cargo` and `rustup`, `dotnet` with `ef`, `tool` and `nuget`, `dart` and `flutter` with `pub`, for C++, `g++`, `gcc`, `clang++`, `clang`, `cmake`, `ctest`, `make`, `ninja`, `gdb`, `valgrind`, `clang-format`, `clang-tidy` and `cppcheck`, for Java, `java`, `javac`, `jar`, `keytool`, `jcmd` and other JDK tools, `mvn` and `gradle`, `kotlinc`, `kotlinc-js`, `kotlin`, `ktlint` and `detekt`, `swift`, `swiftc`, `swiftly`, `swift-format`, `swiftformat` and `swiftlint`, `docker` with Compose and Buildx, `hadolint`, for PHP `php` with Laravel's `artisan`, `composer`, `phpunit`, `phpstan`, `php-cs-fixer`, `phpcs`, `phpcbf` and `pint`, the full `go` toolchain, `gofmt`, `python` with 20 `-m` modules, the Windows `py` launcher, `pip`, `pytest`, `pipx`, `uv`, `uvx`, `poetry`, and for JavaScript `node`, `npm`, `npx`, `yarn`, `pnpm`, `bun`, `deno` and `tsc`, plus `jq`, for JSON `ConvertFrom-Json` and `ConvertTo-Json`, for HTML `tidy`, and for CSS `sass`, `lessc`, `postcss`, `stylelint` and `tailwindcss`, for YAML `yq` and `yamllint`, and for TOML `taplo` and `tombi`), written for CMDUS. |
| Cheat sheets / Tips | 56 cheat sheets (including Systemd, Curl, Chmod, Tmux, SSH, Netstat, Sed, Netcat, OpenSSL, Grep, Git, GitHub Actions, GitHub CLI, Vim, RegEx, Lua, Nix, Windows CMD, Vue, Flask, Arduino, TypeScript, Perl, Django, Selenium, Ruby, React, Swift, Kotlin, Kubernetes, Helm, ES6, Docker, Markdown, HTML, JSON, C, Rust, C# & .NET, Dart & Flutter, Go, Python, PHP, Java, C++, JavaScript, jq, CSS, YAML and TOML) and 64 fundamentals lessons. Every command, snippet and table row has an Explain button. |
| Explain in the library | Every page and all 33,731 imported examples can be explained. Parts without a curated spec are explained from their tldr page and labelled *from tldr-pages*. Dockerfiles, Nix (packages, shells, flakes, NixOS and Home Manager modules), Lua (with LÖVE, Neovim settings, busted tests and rockspecs), JSON (with `package.json`, `tsconfig.json` and JSON Schema keys), YAML (with workflows and actions of GitHub Actions, their expressions and commands, Compose keys, Kubernetes manifests and Helm templates), TOML, HTML (with embedded CSS), CSS, JavaScript (ES6 and later, with React and JSX), TypeScript, Vue components, Arduino sketches, Markdown, regular expressions (also inside `grep`, `sed`, `rg` and similar commands), jq filters (in `jq` and `gh --jq`), JSON fields, search terms and API paths of `gh`, revisions, refspecs, formats and settings of `git`, the files `.gitignore`, `.gitconfig` and `.gitattributes`, unit files of systemd (services, timers, sockets and others, with their commands, times and units), tmux (`.tmux.conf` and its commands, with settings, keys, formats, styles and hooks), Vim (keys, commands, vimrc files, Vim script and Vim9 script, also in `vim -c`) and key sequences have their own explainers. |
| Markdown | Descriptions, tips, cheat sheets, notes and custom sheets render safe Markdown (no raw HTML, http/https/mailto/in-app links only). Shell code fences get Explain buttons. Explanations, command pages, cheat sheets and the workspace can be copied or downloaded as Markdown. |
| Toolbox | Command builder, side-by-side comparison, syntax validator, `docker run` to Compose converter, RegEx tester (sandboxed worker with a 1 s timeout) with replacing, example patterns, code for 8 languages and an explainer, curl (translate into JavaScript, Python and PowerShell, build commands, look up error numbers), cron, systemd (write services and timers, check unit files, show when a timer runs, change times of cron), chmod (modes in every form, the effect of a change, umask and a reader for `ls -l`), subnet, URL, Base64, JSON, JSON ⇄ CSV, HTML (escape and unescape), HTML to JSX for React, CSS (format and minify), YAML ⇄ JSON and TOML ⇄ JSON (validate and convert), PHP `serialize` ⇄ JSON, Java `.properties` ⇄ JSON (and to YAML), text ⇄ C++ string literal, text to a batch file that writes it, JSON to Nix, JSON to Lua, a vimrc to `init.lua` for Neovim, a GitHub address to `gh` commands, commands to a GitHub Actions workflow, a `.gitignore` tester, a certificate reader, a reader for the output of `netstat` and `ss`, a finder for the keys of tmux, a checker for `~/.tmux.conf`, a maker of scripts that open a tmux session, a maker of SSH tunnels, a checker for `~/.ssh/config` and `sshd_config`, a reader for public SSH keys, a maker of Netcat commands, a maker of Sed commands, a translator from `grep` to ripgrep, Git, PowerShell and `findstr`, an Arduino calculator (LED resistor, `analogRead` voltage, Timer1), JSON to TypeScript interfaces, JSON to a Vue component, JSON to Dart, C# or Kotlin, Ruby or Perl classes, Django or Flask models or Rust, Swift or C structs, HTML to Selenium locators and timestamp tools. |
| Workspace | Bookmarks, favorites, collections, Markdown notes, custom commands and Markdown sheets, optional history, JSON import/export and Markdown export. |
| Offline | A PWA service worker caches the app shell. The imported pack can be saved for offline use from Settings. |

## Quick start

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest
npm run build      # typecheck and production build in dist/
```

To regenerate the library from tldr-pages:

```sh
git clone --depth 1 https://github.com/tldr-pages/tldr ../tldr-src
npm run ingest     # writes public/packs/tldr and data/reports/ingest-report.json
```

## Documentation

[ARCHITECTURE](ARCHITECTURE.md) · [SECURITY](SECURITY.md) · [CONTRIBUTING](CONTRIBUTING.md) · [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md) · [CHANGELOG](CHANGELOG.md) · [docs/](docs/)

## License

The code is MIT licensed (see [LICENSE](LICENSE)). The imported tldr-pages content is CC BY 4.0. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
