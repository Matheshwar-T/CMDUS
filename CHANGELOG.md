# Changelog

## 0.55.0 — 2026-12-25

- Redis everywhere: paste commands, and CMDUS explains each command, key, value and argument. It knows 618 commands and subcommands, including JSON, search, streams and vector sets, and also reads the prompt and the answers of `redis-cli`.
- Hints about mistakes: misspelled commands, missing or wrong arguments, commands that do not fit the type of a key, and mistakes in transactions.
- Hints about surprises: `KEYS`, `FLUSHALL`, a lifetime that gets lost, old commands, and passwords in plain text.
- `redis.conf` and `sentinel.conf` are recognized and checked: 227 settings, their values, and servers that are open to every computer.
- Commands `redis-cli`, `redis-server`, `redis-sentinel`, `redis-benchmark`, `redis-check-aof` and `redis-check-rdb` with their options. The Redis command after `redis-cli` and the settings after `redis-server` are explained too.
- Toolbox: writes `redis.conf` and users with rights, checks commands and settings, finds the hash slot of keys, turns CSV into commands, and explains 42 errors.
- Redis cheat sheet, a tip about lifetimes, and a category for Redis and other caches.

## 0.54.0 — 2026-12-25

- MySQL everywhere: paste statements, and CMDUS explains each clause, function, type, table and column. It knows 369 functions, and also reads stored procedures, triggers, events, `DELIMITER` and the commands of the client such as `\G`.
- Hints about mistakes: misspelled words, reserved words as names, clauses in the wrong order, `= NULL`, `COUNT()` in `WHERE`, a wrong number of values, tables that were not named, dates that do not exist, and syntax of other databases.
- Hints about surprises: `UPDATE` and `DELETE` without `WHERE`, `||`, `utf8`, `FLOAT` for money, statements that `ROLLBACK` cannot undo, and statements that MySQL 8.4 and 9 removed.
- Option files (`my.cnf`, `my.ini`) are recognized and checked: misspelled, removed and repeated settings, wrong sizes, and servers that are open to every computer.
- Commands `mysql`, `mysqldump`, `mysqladmin`, `mysqlcheck`, `mysqlimport`, `mysqlshow`, `mysqlslap`, `mysqlbinlog`, `mysql_config_editor` and `mysql_secure_installation` with their options. The statement after `-e` is explained too, and a password in the command gets a warning.
- Toolbox: writes tables, accounts with rights, and backups, checks statements and option files, turns CSV into `INSERT`, and explains 73 error numbers.
- MySQL cheat sheet, a tip about `NULL`, and a category for MySQL and MariaDB.

## 0.53.0 — 2026-12-25

- Nginx everywhere: paste a configuration, and CMDUS explains each directive, value and variable. It knows 843 directives and 166 variables.
- Hints about mistakes: a missing `;` or brace, misspelled directives and variables, directives in the wrong block, wrong values, two websites with the same name, and certificates that are missing.
- Hints about surprises: the `/` at the end of `proxy_pass` and `alias`, `add_header` lines that replace those of the outer block, the order of `allow` and `deny`, old TLS versions, and WebSocket without its header fields.
- Commands `nginx`, `htpasswd` and `certbot` with all their options, apart from options of additional Certbot plugins.
- Toolbox: writes a website (files, app with one page, reverse proxy, several servers, PHP, redirect), checks a configuration, and shows which `location` answers an address and why.
- Nginx cheat sheet, a tip about the slash of `proxy_pass`, and a category for web servers.

## 0.52.0 — 2026-12-25

- Nmap everywhere: `nmap` with all its options, `nping` and `ndiff`.
- Values are explained: ports and ranges, targets with the number of addresses, combined scans such as `-sSV`, scripts and their categories, speeds and times.
- Hints about commands that Nmap refuses: two kinds of TCP scan, `-sn` with `-p`, `-F` with `-p`, wrong ports or addresses, a web address as target, IPv6 without `-6`, `-oA` with `-oN`, a missing file name and long dashes from copied text.
- Hints about surprises: `U:` without `-sU`, a space after a comma, missing root rights, very large networks, scripts that can disturb the target, and `-p22,80` in PowerShell.
- Toolbox: writes Nmap commands, reads results (text, `-oG`, `-oX`) and compares two scans.
- Nmap cheat sheet, and a tip about the ports that Nmap scans by default.

## 0.51.0 — 2026-12-25

- Systemd everywhere: 21 programs such as `systemctl`, `journalctl`, `systemd-analyze`, `systemd-run`, `loginctl` and `resolvectl`, with their options and subcommands.
- Unit files are recognized and explained line by line: services, timers, sockets, paths, mounts, slices and others, with all 507 settings of systemd 263. Programs in `ExecStart=` are explained like commands. Times, time spans, sizes, units, signals, conditions and placeholders such as `%i` are explained too.
- Hints about mistakes in unit files: shell signs in `ExecStart=`, a `%` that is not doubled, paths that are not complete, several `ExecStart=` lines, `Restart=always` with `Type=oneshot`, settings in the wrong section or with typing errors, comments after a value, `512MB`, units without an ending, `network-online.target` without `Wants=`, secrets in `Environment=`, old settings and timers that never run.
- Hints about commands: `journalctl nginx`, `systemctl nginx restart`, a template without a name, `sudo systemctl --user`, `--since 1h`, and times of cron.
- Toolbox: writes services and timers with the commands to start them, checks unit files, shows when a timer runs, and changes times of cron.
- Systemd cheat sheet, and a tip about `start` and `enable`.
- `kill` knows signals by name, such as `-HUP` and `-INT`.

## 0.50.0 — 2026-12-25

- Curl everywhere: all 278 options of curl 8.24, and `wcurl`. It is explained for Bash, Command Prompt and PowerShell.
- Values are explained in detail: headers, JSON, forms and uploads, cookies, logins, proxies, `--resolve`, byte ranges, the names of `-w`, variables of `--expand-…`, and every part of a URL with lists such as `{a,b}` and `[1-9]`.
- Hints about mistakes: a URL without quotes that ends at `&`, JSON sent as a web form, `-d` together with `-F`, `-X GET` with data, `-X HEAD`, a header without a colon, `-C` without a value, a missing `-O`, `-k`, logins over plain HTTP, curly quotes, single quotes in Command Prompt, and `curl` in Windows PowerShell.
- Toolbox: translates a curl command into the HTTP request, JavaScript, Python, PowerShell or a file for `curl -K`, builds commands for three shells, and explains the error numbers.
- Curl cheat sheet, and a tip about curl in scripts.

## 0.49.0 — 2026-12-24

- Chmod everywhere: `chmod`, `chown`, `chgrp`, `umask`, `stat`, `install`, `getfacl`, `setfacl`, `chattr`, `lsattr`, `setcap`, `getcap` and `namei`.
- Modes are explained digit by digit and letter by letter, also with `X`, `s`, `t`, `g=u` and a minus at the start as in `chmod -x`, and also after `mkdir -m`, `install -m` and `find -perm`. Owners, entries of access control lists, attributes, capabilities and the values of `stat -c` are explained too.
- Hints about mistakes: `chmod file 755`, `chmod -r` instead of `-R`, digits above 7, `777`, `-R 644` and `-R 755` on folders, `-R` on folders of the system, private keys that others can read, `chown user.group` and a umask that takes away your own rights.
- Toolbox: the permission calculator reads modes in every form, knows special bits and folders, and writes the commands. It also shows what a change such as `u+x,go-w` does, what new files get with a umask, and what lines of `ls -l` mean.
- Chmod cheat sheet, and a tip about the capital `X`.
- Fixed: joined options with a value, such as `-Dm755`, listed the value as options.

## 0.48.0 — 2026-12-24

- Tmux everywhere: all 92 commands of tmux 3.8 with their options and short names, also several in one line with `\;`.
- `.tmux.conf` has an explainer of its own and is recognised automatically: settings, keys, targets, formats such as `#{?client_prefix,yes,no}`, styles, hooks, `%if`, blocks in braces, and the shell commands inside.
- Hints about mistakes: `tmux attach work` without `-t`, a bare `;`, unknown commands and settings with a suggestion, wrong values and colors, a missing `-g`, keys such as `Ctrl-x`, unquoted braces, and names that newer versions removed, such as `mode-mouse`, `pane-border-fg` and `bind -t vi-copy`.
- Toolbox: finds keys of tmux by name or action, also with the keys of your own file, checks `~/.tmux.conf`, and writes a script that opens a session with windows and panes.
- Tmux cheat sheet rewritten with 22 sections, and a tip about programs that must go on after you log out.

## 0.47.0 — 2026-12-24

- SSH everywhere: `ssh`, `scp`, `sftp`, `sshd`, `ssh-keygen`, `ssh-copy-id`, `ssh-add`, `ssh-agent` and `ssh-keyscan`, plus `sshfs`, `mosh`, `autossh`, `sshpass` and `eval`.
- Forwardings such as `-L 8080:localhost:80` are explained part by part, and from whose point of view each name counts. So are servers, paths, jump hosts, all settings of `-o`, and the command that runs on the server.
- Hints about mistakes: `ssh host:22`, `-P` instead of `-p`, `scp` without a colon, `ssh host cd /tmp && ls`, `ssh` inside of a `while read` loop, open tunnels, weak algorithms and short keys.
- CMDUS warns when a command contains a password, now also for `sshpass -p` and `ssh-keygen -N`.
- Toolbox: writes tunnels as a command and as a block for `~/.ssh/config`, checks `~/.ssh/config` and `sshd_config` line by line, and shows kind, length and fingerprint of public keys. It refuses private keys.
- SSH cheat sheet rewritten with 17 sections, and a tip about `~/.ssh/config`.

## 0.46.0 — 2026-12-24

- Netstat everywhere: `netstat` for Linux with notes for macOS, next to the version for Windows, plus `lsof`, `Get-NetTCPConnection` and `Get-NetUDPEndpoint`.
- Hints when options belong to another system, such as `netstat -tulpn` on Windows or `netstat -ano` on Linux, and when a search for `:80` also finds `:8080`.
- Toolbox: reads the output of `netstat` (Windows in every language, Linux, macOS) and `ss`. It shows which ports are open, who can reach them, and what the states mean.
- Netstat cheat sheet, and a tip about finding the program that uses a port.
- Fixed: `findstr /c:"text"` was reported as incomplete, and its file as search text. `netstat -ANO` in capital letters was unknown.

## 0.45.0 — 2026-12-24

- Sed everywhere: every command of GNU sed scripts is explained, now also `e`, `v` and `#n`.
- A script with an error no longer stays unexplained. CMDUS says what is wrong and where, for example in `s/usr/local/bin/`, with a missing `}` or label, or with lists of different length in `y`.
- Hints about mistakes: `-ie`, `-ni` (which empties the file), `-n` without `p`, `p` without `-n`, `\n` without `-z` or `N`, `sed … f > f`, `+` without `-E`, and variables in single quotes.
- `sed -i '' …` of macOS is read correctly, with a note about Linux.
- Scripts that run programs or write files change the risk of the command.
- Toolbox: writes commands for common edits for GNU sed, macOS, Perl and PowerShell, with all special signs escaped.
- Sed cheat sheet, and a tip about `-i`. `Set-Content` has a spec of its own.

## 0.44.0 — 2026-12-24

- Netcat everywhere: `nc` (OpenBSD version of Debian), `nc.traditional`, `ncat` and `socat` with all their options.
- The addresses of `socat` are explained part by part: type, host, port, options, and the command inside of `EXEC:` and `SYSTEM:`.
- Hints about mistakes, such as `-k` without `-l`, `-l` without `-p` in the traditional version, UDP port tests, file transfers that do not end, and TLS without a check of the certificate.
- Clear warnings if a command connects a shell with the network.
- `/dev/tcp/host/port` in Bash is explained as a network connection. `timeout` and `ss` are explained, and so are the commands inside of `bash -c` and `sh -c`.
- Toolbox: writes the same task for each version of Netcat, `socat`, PowerShell and plain Bash.
- Netcat cheat sheet, and a tip about the versions.

## 0.43.0 — 2026-12-24

- OpenSSL everywhere: `openssl` with all commands and options of version 3.5, the digests and ciphers included.
- It finds mistakes that were tried with OpenSSL: options after a file or number, `-subj` without `/`, a password without `pass:`, short RSA keys, `-days` without `-x509`, `x509 -req` without a key or without the host names, `enc` without `-pbkdf2` or with GCM, and `s_client` that waits for input.
- Passwords in `-pass pass:…`, `-passin` and `-passout` are recognized as secrets.
- Toolbox: a certificate reader for certificates, chains, requests and public keys. It works in the browser and does not read private keys.
- OpenSSL cheat sheet, and a tip about `subjectAltName`.

## 0.42.0 — 2026-12-24

- Grep everywhere: 18 more commands of the family, such as `xzgrep`, `bzgrep`, `zipgrep`, `rgrep`, `ugrep`, `ngrep`, `pgrep` and `pkill`, with all their options.
- It finds common mistakes that were tried with GNU grep: `-ei`, `-o` with `-v`, `-c` with `-o`, `-r` with `*.py`, a folder without `-r`, `--include` with `{a,b}`, a path in `--exclude-dir`, patterns that begin with `-`, and `ps | grep` that finds itself.
- `find -exec`, `-execdir` and `-ok`: the command inside is explained like any other command.
- Patterns in `git grep` and `git log --grep` are explained part by part, and so are the parts of `GREP_COLORS`.
- `findstr` with two words gets a hint about `/c:`, and `grep` in Windows shells a hint about the replacement.
- Toolbox: translates a `grep` command to ripgrep, `git grep`, PowerShell and `findstr`, including the pattern.
- Grep cheat sheet and a tip about the three kinds of patterns.

## 0.41.0 — 2026-12-24

- Git everywhere: `git` with all everyday commands and their options, checked against the help of Git 2.56. `--no-` forms are explained too.
- Values are explained part by part: revisions such as `HEAD~2`, `main@{u}` and `v1.0:file`, ranges, refspecs, path patterns such as `:!dist`, formats of `git log`, `git branch` and `git tag`, and settings.
- It finds common mistakes: typing errors in commands, `git add` without files, `-a` together with files, `git reset --hard` with a file, `git switch origin/main`, `git push --force`, settings that make Git less safe, and `HEAD^` or `stash@{0}` without quotes in Windows shells.
- `.gitignore`, `.gitconfig`, `.gitmodules` and `.gitattributes` are recognized and explained. Commands in aliases are explained at their place in the file. Exceptions that have no effect are reported.
- Toolbox: a `.gitignore` tester shows which pattern matches a path. It was compared with `git check-ignore` on 13,000 random cases.
- The Git cheat sheet has 17 sections, and there is a tip about `git reflog`.

## 0.40.0 — 2026-12-24

- GitHub Actions everywhere: workflow files and `action.yml` are recognized and explained key by key, with events, filters, schedules, permissions, machines and matrix sizes.
- 39 popular actions have a description, with their inputs. Commands in `run` are explained by the Bash, PowerShell or CMD explainer at their place in the file.
- Expressions in `${{ }}` and `if` are explained part by part: contexts, functions and operators.
- It finds common mistakes: unknown keys and events, `needs` of a missing job, jobs that wait for each other, steps without an `id`, conditions that are always true, wrong names of inputs, retired machines and actions, script injection, and code of strangers with `pull_request_target`.
- Toolbox: turns commands into a workflow with setup steps, a matrix and a schedule.
- `act` and `actionlint` with all options, a GitHub Actions cheat sheet, a tip and a category.
- Bash: `case` patterns, function definitions, arrays, regular expressions after `=~` and here-documents are now read correctly. The text of a here-document is no longer explained as commands.

## 0.39.0 — 2026-12-24

- GitHub CLI everywhere: `gh` with all commands, options and aliases of version 2.92, checked against its own help.
- Values are explained too: the fields after `--json`, search terms such as `is:open -label:bug`, paths and parameters of `gh api`, and jq filters.
- It finds common mistakes: fields that a command does not have, `--jq` without `--json`, two ways of merging at once, `gh repo create` without a visibility, secrets in the history of the shell, and `gh api -f`, which sends a POST.
- jq filters are explained part by part, also in `jq` itself.
- Toolbox: turns an address of GitHub into `gh` commands, for pull requests, issues, releases, runs, files, searches, gists and the API.
- GitHub CLI cheat sheet, a tip about `--json`, and a GitHub CLI category.
- Corrected the number of options in the documentation. The count for 0.38.0 left out the options of Python modules; it was 19,158, not 18,932.

## 0.38.0 — 2026-12-24

- Vim everywhere: a new explainer reads keys (`ci"`, `3dw`, `<C-w>v`), commands after `:` with ranges and patterns, vimrc files, Vim script and Vim9 script. It follows the mode, so `x` means something else after `v` or `i`. The names are checked against the manual of Vim 9.2, and the parser against the script files that come with Vim. Neovim additions are included. Vim is detected automatically.
- It finds common mistakes: spaces around `=` in `set`, `no` before an option that is not a switch, a mapping without `<CR>` or one that runs forever, a comment after a mapping, automatic commands without `autocmd!`, `mapleader` set too late, `=` in a condition, `else if`, missing `endif`, `call` or `let`, joining texts with `+`, and `\n` in the new text of `:s`.
- The commands in `vim -c`, `--cmd` and `+command` are explained part by part.
- Specs for `vim`, `vi`, `view`, `gvim`, `vimdiff`, `ex`, `rvim`, `evim`, `vimtutor`, `nvim` and `xxd`.
- Toolbox: rewrites a vimrc as `init.lua` for Neovim.
- Full Vim cheat sheet, a tip about the dot, and more tools in the VIM Text Editor category.

## 0.37.0 — 2026-12-24

- RegEx everywhere: a new explainer reads nested groups, sets, look-around, named groups, flags and references. It knows basic, extended, Perl and Rust syntax. Patterns are detected automatically.
- The pattern inside `grep`, `sed`, `rg`, `fd`, `sd`, `ag`, `ack`, `pcre2grep`, `pdfgrep` and `Select-String` is explained part by part, with the syntax that the options choose. The same holds for `sed` scripts with addresses, `s`, `d`, `p` and the other commands.
- It finds common mistakes: brackets that are never closed, `[A-z]`, words in a set, `^a|b$`, a dot that should be `\.`, missing groups, `|` or `\d` in plain `grep`, look-around in `rg` without `-P`, and patterns that can take extremely long.
- Specs for `rg`, `rga`, `ag`, `ack`, `pcre2grep`, `sd`, `fd`, `grex`, `pdfgrep`, `egrep`, `fgrep`, `zgrep` and `Select-String`; `grep` and `sed` got their missing options. Option names are checked against the sources or help texts.
- After `grep -e` or `sed -e`, the first argument is explained as a file.
- Toolbox: the RegEx tester replaces text, has 14 example patterns, shows named groups and writes code for JavaScript, Python, Java, C#, Go, PHP, Ruby and `grep`.
- Full RegEx cheat sheet, a tip about `^` and `$`, and more tools in the Regular Expressions category.

## 0.36.0 — 2026-12-24

- Lua everywhere: specs for `lua`, `luac`, `luajit`, `luarocks` with all its subcommands, `busted`, `luacheck`, `stylua`, `selene`, `lua-language-server` and `love`, with option names checked against the sources. The code after `lua -e` is explained too.
- Explainer for Lua 5.1 to 5.5 and LuaJIT, with the standard library, Lua patterns, `string.format`, metatables, LÖVE games, Neovim settings, busted tests and rockspecs.
- It finds common mistakes: `!=`, `&&` and `+=`, a missing `then`, `do` or `end`, `else if` instead of `elseif`, `continue`, `+` for texts, `not a == b`, lists that start at 0, `for … in` without `pairs`, colons in tables, too few values for `string.format` and more.
- Toolbox: JSON to Lua.
- Lua cheat sheet, a tip about `0` and empty texts, and a Lua category.

## 0.35.0 — 2026-12-24

- Nix everywhere: specs for 30 commands, from `nix` with all its subcommands, `nix-shell`, `nix-env` and `nix-store` to `nixos-rebuild`, `home-manager`, `darwin-rebuild`, `nh`, `cachix` and `nixfmt`. A command inside `nix develop -c`, `nix shell -c` or `nix-shell --run` is explained too.
- Explainer for the Nix language: packages, development shells, flakes, overlays, and modules of NixOS, Home Manager and nix-darwin.
- It finds common mistakes: a missing `;`, commas in lists, `=` instead of `==`, `if` without `else`, function calls in a list without parentheses, names that refer to themselves, `true` in quotes, passwords in the configuration, downloads without a hash and more.
- Toolbox: JSON to Nix.
- Nix cheat sheet, a tip about lists, and a Nix category with all Nix pages of tldr.
- A command with `--version` or `--help` no longer gets a warning about a missing argument.

## 0.34.0 — 2026-12-24

- Windows CMD everywhere: specs for 96 more commands, from `copy`, `robocopy` and `findstr` to `schtasks`, `sc`, `net`, `netsh`, `reg` and `powercfg`. Their options are compared with the help texts of Windows 11. `dir`, `del`, `ipconfig` and `ping` got their missing options.
- A new parser for batch files: `if` and `else`, all forms of `for`, `goto`, `call`, labels, blocks, `set /a` and `set /p`, `%name:~0,3%`, `%~dp0`, `!name!`, `^` and the command inside `cmd /c`, `forfiles` and `runas`.
- It finds common mistakes: `%name%` in the block that sets it, spaces around `=` in `set`, `cd` without `/d`, `else` in the wrong place, `%i` instead of `%%i`, missing labels, `start` with only a path in quotes, `find` without quotes and more.
- Toolbox: text to a batch file that writes this text.
- Full Windows CMD cheat sheet, a tip about blocks, and all CMD pages of tldr in the Windows CMD category. Pages of Android no longer appear there.

## 0.33.0 — 2026-12-24

- The explainer reads Vue 3 components: the blocks of a `.vue` file, directives with their short forms and modifiers, `{{ }}`, slots, the Composition and Options API, and Vue's own CSS selectors. They are detected automatically, and `vue` code blocks in Markdown get an Explain button.
- It finds common mistakes: a missing `.value`, changed props, `v-for` without `:key`, `v-else` in the wrong place, `{{ }}` in attributes, `v-html` with unsafe text, and things that Vue 3 removed.
- New specs for `create-vue`, `vue`, `vue-cli-service`, `vue-tsc` and `nuxt` (also as `nuxi`), with option names checked against the sources.
- Toolbox: JSON to a Vue component with typed props.
- Vue category, cheat sheet and a tip about `.value`.

## 0.32.0 — 2026-12-24

- Flask everywhere: new specs for `flask` with `flask db` from Flask-Migrate, `gunicorn` and `waitress-serve`, also as `python -m ...`. All option names are checked against the sources.
- `flask db downgrade` is marked as possible data loss.
- Toolbox: JSON to Flask-SQLAlchemy models, with column types, foreign keys and relationships.
- Flask category, cheat sheet and a tip about debug mode.
- Cheat sheets with wide tables no longer make the whole page wider than the window.

## 0.31.0 — 2026-12-24

- The explainer reads Arduino sketches (C++): pins, time, serial port, interrupts, classes and the common libraries. Sketches are detected automatically, and `arduino` and `ino` code blocks in Markdown get an Explain button.
- It finds common mistakes: a missing semicolon, `=` in a condition, wrong capital letters, a wrong number of values, a missing `Serial.begin` or `#include`, numbers that are too large for an Uno, and `delay` or variables without `volatile` in an interrupt.
- New specs for `arduino-cli`, `pio`, `avrdude` and `esptool`, with option names checked against the sources.
- Toolbox: Arduino calculator for LED resistors, `analogRead` voltages and Timer1 interrupts.
- Arduino category, cheat sheet and a tip about `delay`.
- Code with several lines is no longer centered in the explanation.

## 0.30.0 — 2026-12-23

- The JavaScript explainer now reads TypeScript, also with JSX: types, interfaces, enums, generics, classes with `private` and `abstract`, decorators, `as`, `satisfies` and more. It warns about `any`, missing type arguments, types that are used as values and plain values that do not fit their type.
- `ts` and `tsx` code blocks in Markdown get an Explain button.
- All options of `tsc` 7, and new specs for `tsx`, `ts-node`, `tsup` and `typedoc`, with option names checked against the sources. `tsc --strict false` is understood.
- Toolbox: JSON to TypeScript interfaces. It tells a missing key (`?`) from `null`.
- TypeScript category, cheat sheet and a tip about tools that do not check types.

## 0.29.0 — 2026-12-23

- Perl everywhere: new specs for `perl`, `prove`, `cpan`, `cpanm`, `carton`, `perldoc`, `perltidy`, `perlcritic`, `plackup` and `perlbrew`, with option names checked against the sources.
- Short options with a value in the same word are split as the program does it: `perl -0777ne`, `perl -lanF:`, `perl -ne'print'`. This also works for other tools.
- With `perl -e` and `ruby -e`, the words after the code are no longer called the script.
- Toolbox: JSON to Perl classes that need no modules.
- Perl category, cheat sheet and a tip about `-pie`.

## 0.28.0 — 2026-12-23

- Django everywhere: a new spec for `django-admin` with all built-in commands. It also explains `python manage.py ...`, `./manage.py ...` and `python -m django ...`. All option names are checked against the Django source.
- `flush`, `migrate <app> zero` and `collectstatic --clear` are marked as possible data loss.
- Toolbox: JSON to Django models, with field types for dates, email addresses, URLs and UUIDs, and `ForeignKey` for nested data.
- Django category, cheat sheet and a tip about checking migrations.
- `python -Wa` is explained in all shells.

## 0.27.0 — 2026-12-23

- Selenium everywhere: new specs for `selenium-server` with all its commands, `selenium-manager`, `chromedriver`, `msedgedriver`, `geckodriver` and `selenium-side-runner`. Option names of the server, Selenium Manager and geckodriver are checked against the official sources.
- `java -jar selenium-server.jar hub` explains the server and its options.
- Selenium code in JavaScript: locators, conditions, keys and methods of the driver, elements and actions are explained. Warnings for a missing `await`, `quit()` or `perform()`, fixed pauses and wrong locators.
- Toolbox: locators from an HTML element for Python, Java, JavaScript, C# and Ruby.
- Selenium category, cheat sheet and a tip about waiting.
- Fixed: options with a quoted value, such as `docker run --name="web" nginx` or `git commit -m"text"`, were read as plain arguments.
- Code that starts with `await name.method(` is detected as JavaScript.

## 0.26.0 — 2026-12-23

- Ruby everywhere: new specs for `ruby`, `irb`, `erb`, `gem`, `bundle`, `rake`, `rails`, `rspec`, `rubocop` and `rbenv`. Most option names are checked against the official sources.
- Database tasks of Rails such as `db:reset` and `db:drop` are marked as possible data loss, with `rails`, `bin/rails` and `rake`.
- `bin/rails`, `bin/rake`, `bin/bundle`, `bin/rspec` and `bin/rubocop` are recognized.
- Joined options such as `ruby -pi -e` and `ruby -pi.bak -e` are read correctly.
- Ruby category, cheat sheet and a tip about `bundle exec`.
- Toolbox: JSON to Ruby classes with `Data.define`. The output was run with Ruby 3.3.4.

## 0.25.0 — 2026-12-23

- React everywhere: the JavaScript explainer reads JSX and describes elements, components, props, events, keys, hooks and the exports of `react` and `react-dom`. Code with JSX is detected automatically, and `jsx` blocks in Markdown have an Explain button.
- It finds common React mistakes: HTML attribute names, missing or poor keys, hooks in conditions, loops or events, async effects, changed state, functions that are called too early, and fields that nobody can change.
- New specs for `vite`, `next`, `create-next-app`, `react-router`, `vitest`, `shadcn`, `create-react-app` and `react-scripts`, and a complete one for `create-vite`. Most option names are checked against the official sources.
- `npm create vite@latest app -- --template react` is explained up to the options of the starter, with a warning when `--` is missing.
- Options whose value may be left out, such as `vite --host --port 3000`, are read correctly.
- React category, cheat sheet and a tip about `npm create`.
- Toolbox: HTML to JSX.
- New dependency: `acorn-jsx` (MIT), used only to parse.

## 0.24.0 — 2026-12-23

- Swift everywhere: new specs for `swift` (with `build`, `run`, `test`, `package`, `sdk`, `format` and registries), `swiftc`, `swiftly`, `swift-format`, `swiftformat` and `swiftlint`. The option names are checked against the official sources.
- `swiftly run` recognizes the version (`+6.2`) anywhere in the command.
- Swift category, cheat sheet and a tip about debug and release builds.
- Toolbox: JSON to Swift structs for `Codable`. The output was compiled and run with Swift 6.4.4.
- New spec for the shell command `shift`.

## 0.23.0 — 2026-12-23

- Kotlin everywhere: new specs for `kotlinc`, `kotlinc-js`, `kotlin`, `ktlint` and `detekt`. The option names are checked against the compiler of Kotlin 2.2.20 and the official sources.
- `gradle`: the tasks `compileKotlin`, `ktlintCheck`, `ktlintFormat` and `detekt`.
- Kotlin category, cheat sheet and a tip about `MainKt` and `-include-runtime`.
- Toolbox: JSON to Kotlin data classes for `kotlinx.serialization`.

## 0.22.0 — 2026-12-23

- Kubernetes everywhere: full specs for `kubectl` (all subcommands), `helm` and `minikube`, and a spec for `kind`. The option names are checked against the official references.
- `kubectl` arguments are read by their form: resource types with short names (`po`, `svc`), `type/name`, `key=value` and ports.
- The YAML explainer describes the fields of Kubernetes manifests and kustomizations, checked against the official API schema, and Helm templates. It finds common mistakes, such as labels that do not match, unquoted numbers in `env`, and Secrets that are not base64.
- Kubernetes manifests are detected automatically.
- Cheat sheets for manifests and Helm, a much larger `kubectl` sheet, a tip, and 17 more library pages in the Kubernetes category.
- Commands inside containers (`kubectl exec`, `docker exec`) are read as Linux commands in PowerShell and cmd too, and joined options such as `-it` work there.
- Subcommands can have aliases. The option and subcommand counts now include every level.

## 0.21.0 — 2026-12-23

- ES6 everywhere: the Explain page has a new environment, JavaScript (ES6+). It explains arrow functions, destructuring, spread, template literals, classes, modules, promises, generators and newer syntax part by part, and names the version that added them.
- It shows the place of syntax errors and warns about common mistakes, such as assigning to a constant or `==`.
- ES6 cheat sheet and a tip about `const`. JavaScript code blocks in Markdown get Explain buttons.
- New dependency: `acorn` (MIT), a JavaScript parser. It only reads code and never runs it.

## 0.20.0 — 2026-12-23

- C everywhere: new specs for `cc`, `ar`, `nm`, `objdump`, `readelf`, `objcopy`, `strip`, `size`, `ldd`, `gcov` and `pkg-config`, checked against the official manuals.
- `gcc` and `clang`: more options for C, such as `-Wstrict-prototypes`, `-Wvla` and `--coverage`.
- C category, cheat sheet (with `printf` formats) and a tip about `int f(void)`. `gcc` and `clang` moved from the C++ to the C category.
- Toolbox: JSON to C structs, with the data as constants.

## 0.19.0 — 2026-12-23

- Rust everywhere: new specs for `cargo`, `rustc`, `rustup` and `rustfmt`, checked against the tools of Rust 1.100.
- Rust category, cheat sheet (with `Cargo.toml`) and a tip about `cargo check` and `--release`.
- Toolbox: JSON to Rust structs for serde.
- `+nightly` in `cargo +nightly build` is explained.
- PowerShell: options that differ only in case, such as `rustc -O` and `-o`, are no longer mixed up.

## 0.18.0 — 2026-12-23

- C# everywhere: a new spec for `dotnet` with its subcommands, including `ef`, `tool`, `nuget`, `sln` and `workload`, checked against the official documentation.
- C# & .NET category, cheat sheet (with project file settings) and a tip about `dotnet publish`.
- Toolbox: JSON to C# classes for System.Text.Json.
- An argument before a subcommand is explained, as in `dotnet sln app.sln add x.csproj`.
- `--name:value` options such as `--property:Version=1.2.3` are explained.

## 0.17.0 — 2026-12-23

- Dart everywhere: new specs for `dart` and `flutter` with all common subcommands, including `pub`, checked against the official sources.
- Dart & Flutter category, cheat sheet (with `pubspec.yaml`) and a tip about package versions.
- Toolbox: JSON to Dart classes with `fromJson` and `toJson`.
- Options after a script now belong to the script in `dart run app.dart --name x`.
- Explaining very deeply nested JSON arrays is much faster.

## 0.16.0 — 2026-12-23

- JSON everywhere: a new explainer that shows the path of every key, explains escapes, and says exactly what is wrong and where. It knows the keys of `package.json`, `tsconfig.json` and JSON Schema, and reads JSON Lines.
- JSON is detected automatically in Explain.
- JSON cheat sheet, a tip about the strict syntax, and more tools in the JSON category.
- New specs for `Get-Content`, `ConvertFrom-Json` and `ConvertTo-Json`.
- Toolbox: JSON ⇄ CSV. The JSON formatter now shows the line and column of an error, and warns about repeated keys and rounded numbers.

## 0.15.0 — 2026-12-23

- HTML everywhere: a new explainer for every element and attribute of the HTML standard, character references, and CSS in `<style>` and `style`. It warns about unclosed tags, repeated ids, missing `alt` text, obsolete elements and similar mistakes.
- HTML is detected automatically in Explain.
- HTML category, cheat sheet and a tip about checking HTML, plus a full spec for `tidy`.
- Toolbox: escape text for HTML, and decode entities.

## 0.14.0 — 2026-12-23

- C++ everywhere: new specs for `g++`, `gcc`, `clang++`, `clang`, `cmake`, `ctest`, `make`, `ninja`, `gdb`, `valgrind`, `clang-format`, `clang-tidy` and `cppcheck`, with option names checked against the official manuals and sources. Versioned names such as `g++-14` work too.
- C++ category, cheat sheet and a tip about warnings and sanitizers.
- Toolbox: text to C++ string literal or raw string, and back.
- Words after `--` are explained as options for the inner tool, for example in `clang-tidy a.cpp -- -Iinclude`.
- `make -j test` no longer reads `test` as the number of jobs.
- `./program` is described as a local program instead of an unrecognized command.

## 0.13.0 — 2026-12-23

- Java everywhere: new specs for `java`, `javac`, `jar`, `jshell`, `javap`, `javadoc`, `jdeps`, `jlink`, `jps`, `jstack`, `jmap`, `jcmd`, `keytool`, Maven and Gradle (with `mvnw` and `gradlew`), checked against the JDK 25 manual pages, the Maven source and the Gradle user guide.
- Java category, cheat sheet and a tip about option order.
- Toolbox: Java `.properties` to JSON or YAML, and JSON to `.properties`.
- Options with a directly attached value, such as `-Xmx2g`, `-Dname=value` and `-Xlint:all`, are split into option and value.
- Common Maven phases and goals and Gradle tasks have their own explanations and risks.
- Warns when a Java option comes after the program, where Java ignores it.

## 0.12.0 — 2026-12-23

- PHP everywhere: new specs for `php`, `composer`, `phpunit`, `phpstan`, `php-cs-fixer`, `phpcs`, `phpcbf`, `pint` and Laravel's `php artisan`, with option names checked against the official references.
- PHP category, cheat sheet and a tip about `composer.lock`.
- Toolbox: PHP `serialize` to JSON and back, and JSON to PHP array code. It reads data only and creates no objects.
- Tools in `vendor/bin` and `node_modules/.bin`, and `.phar` files, are recognized by name. `php vendor/bin/phpunit` explains the tool too.
- Fixed: options after a script name (`php job.php -v`, `python app.py -v`, `node app.js -p`) were explained as options of the interpreter. They belong to the script.

## 0.11.0 — 2026-12-23

- Docker everywhere: the `docker` spec now covers containers, images, networks, volumes, contexts, system, Compose and Buildx, with flags checked against the official references. New specs for `docker-compose` and `hadolint`.
- Dockerfile explainer: every instruction and option, with the shell code in `RUN` explained too. It warns about secrets in `ENV` and `ARG`, unpinned base images, invalid exec forms and repeated `CMD`.
- Compose files: the YAML explainer describes Compose keys by their place in the file.
- Toolbox: `docker run` to Compose converter. Options it cannot convert are listed, not dropped silently.
- Larger Docker cheat sheet, a tip about volumes, and Podman pages in the Docker & Containers category.
- Markdown code blocks in Dockerfile, YAML, TOML and CSS get an Explain button.
- Fixed: subcommand pages such as `docker build` were not used when explaining imported commands.

## 0.10.0 — 2026-12-23

- Explain works for everything in Cheat Sheets and Commands. Every sheet command, snippet and table row has an Explain button, and so does every row of the Commands list.
- Commands without a curated spec are now explained from their tldr page: what the command does, and for each part the example that uses it, labelled *from tldr-pages*. Parts that the page does not cover stay *unknown*.
- New explainers for YAML, TOML, CSS, Markdown, regular expressions and key sequences such as `<Ctrl b><d>`.
- 27 new curated specs, including `tmux`, `ssh-keygen`, `ssh-copy-id`, `gzip`, `read`, `set`, `ruff`, `mypy`, `eslint`, `golangci-lint`, `glow`, `Get-Command`, `Get-Help`, `Get-Member`, `Sort-Object`, and CMD `set`, `echo` and `setx`.
- The Bash engine now explains `[[ ]]` and `[ ]` conditions and `for ((...))` loops. Go style `-flag=value` options and `name@version` packages are recognized. PowerShell and CMD read `{{placeholders}}` as placeholders, not script blocks or pipes.

## 0.9.0 — 2026-12-23

- TOML everywhere: curated `taplo` and `tombi` specs; TOML cheat sheet (values, strings, tables, traps, tools); "the last header owns the key" tip.
- The YAML category is now YAML & TOML. tldr-pages has no pages for TOML tools, so a separate category would be empty.
- Toolbox: TOML ⇄ JSON validator and converter. Dates, `inf` and `nan` become JSON strings; `null` and integers too large for JavaScript are errors instead of silent changes.
- New dependency: `smol-toml` (BSD-3-Clause), loaded on demand.

## 0.8.0 — 2026-12-11

- YAML everywhere: curated `yq` (mikefarah v4) and `yamllint` specs; new YAML category (yq moved from JSON); YAML cheat sheet (syntax, strings, YAML 1.1 traps, anchors, yq, yamllint); "quote values that only look like text" tip.
- Toolbox: YAML ⇄ JSON validator and converter (YAML 1.2, all documents, duplicate keys rejected, alias expansion capped against "billion laughs" input).
- New dependency: `yaml` (ISC), loaded on demand.

## 0.7.0 — 2026-12-11

- CSS everywhere: curated `sass`, `lessc`, `postcss`, `stylelint` and `tailwindcss` specs; new CSS & Styling category; CSS cheat sheet (selectors, box model, Flexbox, Grid, custom properties, responsive, nesting, tools); glob-quoting tip.
- Toolbox: CSS formatter and minifier. It changes only whitespace and comments, keeps strings and `/*! */` license comments, and rejects unclosed strings, comments or braces.

## 0.6.0 — 2026-12-11

- jq everywhere: curated `jq` spec (all jq 1.7 options), jq cheat sheet and a "plain text out of JSON" tip.
- Options can now take more than one value (`moreArgs`), so `jq --arg name value` explains both words.
- Explanation cards keep the case of option names (`-r` no longer shows as `-R`).

## 0.5.0 — 2026-12-11

- JavaScript everywhere: curated `node`, `npm` (30 subcommands), `npx`, `yarn`, `pnpm`, `bun`, `deno` (with `--allow-*` permission flags) and `tsc`.
- The JavaScript & Node.js category now owns npm, yarn, pnpm and bun, which were filed under package managers, plus more tools (tsx, biome, nodemon, pm2 and others).
- JavaScript & Node.js cheat sheet and an "npm install or npm ci?" tip.

## 0.4.0 — 2026-12-11

- Python everywhere: curated `pip` (alias `pip3`, 14 subcommands), `pytest`, `pipx`, `uv` (with `pip`, `python` and `tool` groups), `uvx`, `poetry` and the Windows `py` launcher; `python` gains more interpreter flags and 20 `-m` modules (`pip`, `pytest`, `unittest`, `pdb`, `timeit`, `cProfile` and more).
- The Python category now owns pip, pipx, poetry, uv and conda, which were filed under package managers.
- Python cheat sheet (run, venv, pip, test, tools, uv, Poetry) and a "Which Python, which pip?" tip.

## 0.3.0 — 2026-12-11

- Go everywhere: curated `go` spec (20 subcommands including `mod` and `work`, build/test flags) and `gofmt`; Go category (30 pages); Go cheat sheet; Go package-pattern tip.
- Explanation cards render inline Markdown.

## 0.2.0 — 2026-12-11

- Markdown support everywhere: a safe renderer for descriptions, tips, cheat sheets, notes and custom sheets; Copy as Markdown and .md downloads for explanations, command pages, cheat sheets and the workspace.
- New Markdown cheat sheet, Markdown tip, Markdown & Docs category (26 pages) and curated `pandoc` spec.

## 0.1.0 — 2026-12-11

- First release: command explainer (bash, PowerShell, CMD, SQL), library of 7,729 tldr-pages entries in 51 categories, 47 curated command specs, 13 cheat sheets, 15 tips, developer toolbox, local workspace, and PWA offline support.
