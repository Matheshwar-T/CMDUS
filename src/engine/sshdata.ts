/** Settings of ssh_config(5) and sshd_config(5), OpenSSH 10. The allowed values come from readconf.c, servconf.c and servconf.h.
 * Kinds: f yes/no · e:a,b one of these · t time · T time or `none` · n number · p port · l log level · y log facility · 1 one value · + several values
 * c command until the end of the line · L R D forwarding · a:cipher|mac|kex|sig list of algorithms · ? no check.
 * `!` after a name of the server means: also allowed inside of `Match`. */
const CLIENT = `
Host|+|Starts a block for these names. It ends at the next \`Host\` or \`Match\`. \`*\` and \`?\` are wildcards, \`!\` excludes a name.
Match|+|Starts a block that applies only if all conditions are true.
Include|+|Reads further configuration files.
AddKeysToAgent|?|Adds a key to the agent after its first use.
AddressFamily|e:any,inet,inet6|Which kind of address to use.
BatchMode|f|Never asks for anything. For scripts: ssh fails instead of waiting for a password.
BindAddress|1|Own address from which the connection starts.
BindInterface|1|Own network interface from which the connection starts.
CanonicalDomains|+|Domains to try for short host names.
CanonicalizeFallbackLocal|f|Whether the normal name search is used if no domain fits.
CanonicalizeHostname|e:yes,no,true,false,always|Whether ssh turns short host names into full ones itself.
CanonicalizeMaxDots|n|How many dots a name may have to be completed.
CanonicalizePermittedCNAMEs|+|Rules for following aliases in DNS.
CASignatureAlgorithms|a:sig|Signature methods allowed for certificate authorities.
CertificateFile|1|File with your SSH certificate.
ChannelTimeout|+|After which time unused channels are closed.
CheckHostIP|f|Also checks the IP address of the server in the file of known hosts.
Ciphers|a:cipher|Allowed encryption methods, best first.
ClearAllForwardings|f|Removes all forwardings from the files and the command line.
Compression|e:yes,no|Compresses the data. Helps on slow connections.
ConnectionAttempts|n|How often ssh tries to connect.
ConnectTimeout|T|How long ssh waits for the server.
ControlMaster|e:yes,no,true,false,ask,auto,autoask|Shares one connection between several sessions.
ControlPath|1|Socket file for the shared connection.
ControlPersist|?|How long the shared connection stays open after the last session.
DynamicForward|D|Opens a SOCKS proxy.
EnableEscapeCommandline|f|Allows the command line behind \`~C\`.
EnableSSHKeysign|f|Allows the helper \`ssh-keysign\` for logins based on the host.
EscapeChar|1|Key for special functions in a session, normally \`~\`.
ExitOnForwardFailure|f|Ends ssh if a forwarding cannot be set up.
FingerprintHash|e:md5,sha256|Kind of checksum for showing keys.
ForkAfterAuthentication|f|Goes to the background after the login. Same as \`-f\`.
ForwardAgent|1|Lets the server use your key agent during the connection.
ForwardX11|f|Shows graphical programs of the server on your screen.
ForwardX11Timeout|T|How long untrusted X11 connections are accepted.
ForwardX11Trusted|f|Gives graphical programs of the server full access to your screen.
GatewayPorts|f|Lets other computers use your forwarded local ports.
GlobalKnownHostsFile|+|File with the known servers for all users.
GSSAPIAuthentication|f|Allows login with GSSAPI, for example Kerberos.
GSSAPIDelegateCredentials|f|Passes the Kerberos login on to the server.
HashKnownHosts|f|Hides the server names in the file of known hosts.
HostbasedAcceptedAlgorithms|a:sig|Signature methods for logins based on the host.
HostbasedAuthentication|f|Allows login because the client computer is trusted.
HostKeyAlgorithms|a:sig|Allowed kinds of server keys, best first.
HostKeyAlias|1|Name under which the key of the server is stored.
Hostname|1|Real name or address of the server.
IdentitiesOnly|f|Offers only the keys that are set here, not every key of the agent.
IdentityAgent|1|Socket of the key agent.
IdentityFile|1|File with your private key.
IgnoreUnknown|1|Settings that ssh skips if it does not know them.
IPQoS|+|Priority of the network packets.
KbdInteractiveAuthentication|f|Allows login by questions, for example a password with a second factor.
KbdInteractiveDevices|1|Methods for login by questions.
KexAlgorithms|a:kex|Allowed methods for the key exchange, best first.
KnownHostsCommand|c|Program that prints known server keys.
LocalCommand|c|Command that runs on your computer after the connection. Needs \`PermitLocalCommand yes\`.
LocalForward|L|Forwards a local port through the server.
LogLevel|l|How much ssh reports.
LogVerbose|+|Reports more for single parts of the program.
MACs|a:mac|Allowed methods that protect the data against changes.
NoHostAuthenticationForLocalhost|f|Skips the check of the server key for your own computer.
NumberOfPasswordPrompts|n|How often ssh asks for the password.
ObscureKeystrokeTiming|?|Hides the rhythm of your typing from listeners.
PasswordAuthentication|f|Whether ssh offers login with a password.
PermitLocalCommand|f|Allows \`LocalCommand\`.
PermitRemoteOpen|+|Targets that a remote SOCKS proxy may reach.
PKCS11Provider|1|Library for keys on a smart card.
Port|p|Port of the server.
PreferredAuthentications|1|Order of the login methods.
ProxyCommand|c|Command that makes the connection. \`%h\` is the server and \`%p\` the port.
ProxyJump|1|Goes through one or more other servers first.
ProxyUseFdpass|f|\`ProxyCommand\` hands over the open connection and ends.
PubkeyAcceptedAlgorithms|a:sig|Signature methods for login with a key.
PubkeyAuthentication|e:yes,no,true,false,unbound,host-bound|Whether ssh offers login with a key.
RefuseConnection|1|Stops the connection and shows this message.
RekeyLimit|?|After how much data or time the session key is renewed.
RemoteCommand|c|Command that runs on the server.
RemoteForward|R|Forwards a port of the server to your side.
RequestTTY|e:yes,no,true,false,force,auto|Whether the server opens a terminal.
RequiredRSASize|n|Smallest RSA key in bits that is accepted.
RevokedHostKeys|1|File with server keys that are no longer trusted.
SecurityKeyProvider|1|Library for security keys (FIDO).
SendEnv|+|Environment variables that go to the server.
ServerAliveCountMax|n|After how many unanswered signs of life ssh ends.
ServerAliveInterval|T|Sends a sign of life after this quiet time. Keeps connections open.
SessionType|e:none,subsystem,default|What the session is for.
SetEnv|+|Sets environment variables on the server.
StdinNull|f|Reads no input. Same as \`-n\`.
StreamLocalBindMask|1|Permissions of new socket files.
StreamLocalBindUnlink|f|Replaces an existing socket file.
StrictHostKeyChecking|e:yes,no,true,false,ask,off,accept-new|What ssh does if it does not know the key of a server.
SyslogFacility|y|Category in the system log.
Tag|1|Name that a \`Match tagged\` line can use.
TCPKeepAlive|e:yes,no,true,false,transport,all|Lets the system notice broken connections.
Tunnel|e:yes,no,true,false,point-to-point,ethernet|Opens a network tunnel (VPN).
TunnelDevice|1|Tunnel devices on both sides.
UpdateHostKeys|e:yes,no,true,false,ask|Learns new keys from a server that is already known.
User|1|User name on the server.
UserKnownHostsFile|+|Your file with the keys of known servers.
VerifyHostKeyDNS|e:yes,no,true,false,ask|Checks the key of the server with DNS.
VersionAddendum|?|Extra text in the greeting of the program.
VisualHostKey|f|Shows the key of the server as a small picture.
WarnWeakCrypto|e:yes,no,true,false,no-pq-kex|Whether ssh warns about weak methods.
XAuthLocation|1|Path of the program \`xauth\`.`;

const SERVER = `
Match|+|Starts a block that applies only if all conditions are true. It ends at the next \`Match\` or at the end of the file.
Include!|+|Reads further configuration files.
AcceptEnv!|+|Environment variables that a client may send.
AddressFamily|e:any,inet,inet6|Which kind of address the server uses.
AgentSocketPath!|1|Where sockets for forwarded agents are made.
AllowAgentForwarding!|f|Whether clients may forward their key agent.
AllowGroups!|+|Only members of these groups may log in.
AllowStreamLocalForwarding!|e:yes,all,no,remote,local|Whether Unix sockets may be forwarded.
AllowTcpForwarding!|e:yes,all,no,remote,local|Whether ports may be forwarded.
AllowUsers!|+|Only these users may log in.
AuthenticationMethods!|+|Which login methods are needed, for example a key and a password together.
AuthorizedKeysCommand!|c|Program that prints the allowed keys of a user.
AuthorizedKeysCommandUser!|1|User who runs \`AuthorizedKeysCommand\`.
AuthorizedKeysFile!|+|File with the allowed public keys of a user.
AuthorizedPrincipalsCommand!|c|Program that prints the allowed names in certificates.
AuthorizedPrincipalsCommandUser!|1|User who runs \`AuthorizedPrincipalsCommand\`.
AuthorizedPrincipalsFile!|1|File with the allowed names in certificates.
Banner!|1|Text file that is shown before the login.
CASignatureAlgorithms!|a:sig|Signature methods allowed for certificate authorities.
ChannelTimeout!|+|After which time unused channels are closed.
ChrootDirectory!|1|Locks users into this folder. It must belong to root, and nobody else may write to it.
Ciphers|a:cipher|Allowed encryption methods.
ClientAliveCountMax!|n|After how many unanswered signs of life the server ends the connection.
ClientAliveInterval!|t|Sends a sign of life after this quiet time.
Compression|e:yes,delayed,no|Whether data may be compressed after the login.
DenyGroups!|+|Members of these groups may not log in.
DenyUsers!|+|These users may not log in.
DisableForwarding!|f|Turns every kind of forwarding off.
ExposeAuthInfo!|f|Gives the session a file that says how the user logged in.
FingerprintHash|e:md5,sha256|Kind of checksum for keys in the log.
ForceCommand!|c|Always runs this command, whatever the client asks for.
GatewayPorts!|e:yes,no,clientspecified|Who can reach ports that clients forward to the server.
GSSAPIAuthentication!|f|Allows login with GSSAPI, for example Kerberos.
GSSAPICleanupCredentials|f|Deletes the stored login of the user at logout.
GSSAPIDelegateCredentials|f|Accepts a passed on Kerberos login.
GSSAPIStrictAcceptorCheck|f|Accepts only the host name of this server.
HostbasedAcceptedAlgorithms!|a:sig|Signature methods for logins based on the host.
HostbasedAuthentication!|f|Allows login because the client computer is trusted.
HostbasedUsesNameFromPacketOnly!|f|Trusts the name that the client sends.
HostCertificate|1|Certificate of the server.
HostKey|1|File with a private key of the server.
HostKeyAgent|1|Agent that holds the private keys of the server.
HostKeyAlgorithms|a:sig|Kinds of server keys that are offered.
IgnoreRhosts!|e:yes,no,shosts-only|Ignores the old files \`.rhosts\` and \`.shosts\`.
IgnoreUserKnownHosts|f|Uses only the known hosts of the system.
IPQoS!|+|Priority of the network packets.
KbdInteractiveAuthentication!|f|Allows login by questions. With PAM, this can also ask for the password.
KerberosAuthentication!|f|Checks passwords with Kerberos.
KerberosGetAFSToken|f|Gets an AFS token before opening the home folder.
KerberosOrLocalPasswd|f|Tries the local password if Kerberos fails.
KerberosTicketCleanup|f|Deletes the Kerberos ticket at logout.
KexAlgorithms|a:kex|Allowed methods for the key exchange.
ListenAddress|+|Address on which the server listens.
LoginGraceTime|t|How long a login may take. \`0\` means no limit.
LogLevel!|l|How much the server writes to the log.
LogVerbose!|+|Reports more for single parts of the program.
MACs|a:mac|Allowed methods that protect the data against changes.
MaxAuthTries!|n|How many login attempts one connection has.
MaxSessions!|n|How many sessions one connection may open. \`0\` allows only forwarding.
MaxStartups|1|How many connections without login may be open: \`start:rate:full\`.
ModuliFile|1|File with numbers for the key exchange.
PAMServiceName!|1|Name of the service in PAM.
PasswordAuthentication!|f|Whether login with a password is allowed.
PermitEmptyPasswords!|f|Whether accounts without password may log in.
PermitListen!|+|Ports on which remote forwardings may listen.
PermitOpen!|+|Targets that forwardings may reach.
PermitRootLogin!|e:yes,no,prohibit-password,without-password,forced-commands-only|Whether root may log in.
PermitTTY!|f|Whether users get a terminal.
PermitTunnel!|e:yes,no,point-to-point,ethernet|Whether network tunnels are allowed.
PermitUserEnvironment|1|Whether users may set environment variables for the login.
PermitUserRC!|f|Whether the file \`~/.ssh/rc\` runs at login.
PerSourceMaxStartups|1|How many connections without login one address may have.
PerSourceNetBlockSize|1|How many bits of an address count as the same source.
PerSourcePenalties|+|Blocks addresses for some time after failed logins.
PerSourcePenaltyExemptList|1|Addresses without penalties.
PidFile|1|File with the process number of the server.
Port|p|Port on which the server listens.
PrintLastLog|f|Shows the last login.
PrintMotd|f|Shows the message of the day.
PubkeyAcceptedAlgorithms!|a:sig|Signature methods for login with a key.
PubkeyAuthOptions!|1|Extra demands on security keys, such as a touch.
PubkeyAuthentication!|f|Whether login with a key is allowed.
RDomain!|1|Routing table for the session.
RefuseConnection!|f|Refuses every connection.
RekeyLimit!|?|After how much data or time the session key is renewed.
RequiredRSASize!|n|Smallest RSA key in bits that is accepted.
RevokedKeys!|+|File with keys that are no longer allowed.
SecurityKeyProvider|1|Library for security keys (FIDO).
SetEnv!|+|Sets environment variables for all sessions.
SshdAuthPath|1|Path of the program for the login. Meant for tests.
SshdSessionPath|1|Path of the program for sessions. Meant for tests.
StreamLocalBindMask!|1|Permissions of new socket files.
StreamLocalBindUnlink!|f|Replaces an existing socket file.
StrictModes|f|Refuses keys if other users can change the files or folders.
Subsystem!|+|Names a service and its program. \`sftp\` is needed for file transfer.
SyslogFacility|y|Category in the system log.
TCPKeepAlive|e:yes,no,true,false,transport,all|Lets the system notice broken connections.
TrustedUserCAKeys!|1|Certificate authorities that may confirm users.
UnusedConnectionTimeout!|T|Ends connections without an open channel after this time.
UseDNS|f|Looks up the name of the client. Can slow down the login.
UsePAM|f|Uses the login system PAM of Linux.
VersionAddendum|?|Extra text in the greeting of the server.
WarnWeakCrypto|e:yes,no,true,false,no-pq-kex|Whether weak methods are noted in the log.
X11DisplayOffset!|n|First screen number for X11.
X11Forwarding!|f|Whether graphical programs may be forwarded.
X11UseLocalhost!|f|Offers forwarded screens only on the server itself.
XAuthLocation|1|Path of the program \`xauth\`.`;

export interface SshKey { name: string; kind: string; text: string; match: boolean }
const read = (t: string) => new Map(t.trim().split('\n').map(l => {
  const [n, kind, ...text] = l.split('|'), name = n.replace('!', '');
  return [name.toLowerCase(), { name, kind, text: text.join('|'), match: n.endsWith('!') }] as [string, SshKey];
}));
export const SSH_KEYS = { client: read(CLIENT), server: read(SERVER) };

/** Older names that still work. */
export const SSH_ALIASES: Record<string, string> = {
  challengeresponseauthentication: 'kbdinteractiveauthentication', skeyauthentication: 'kbdinteractiveauthentication', tisauthentication: 'kbdinteractiveauthentication', dsaauthentication: 'pubkeyauthentication',
  hostbasedkeytypes: 'hostbasedacceptedalgorithms', hostbasedacceptedkeytypes: 'hostbasedacceptedalgorithms', pubkeyacceptedkeytypes: 'pubkeyacceptedalgorithms', keepalive: 'tcpkeepalive', identityfile2: 'identityfile', smartcarddevice: 'pkcs11provider', hostdsakey: 'hostkey',
};
/** Settings without any effect today. */
export const SSH_OLD = {
  client: 'protocol cipher fallbacktorsh globalknownhostsfile2 rhostsauthentication userknownhostsfile2 useroaming usersh useprivilegedport afstokenpassing kerberosauthentication kerberostgtpassing rsaauthentication rhostsrsaauthentication compressionlevel'.split(' '),
  server: 'serverkeybits keyregenerationinterval rhostsauthentication rhostsrsaauthentication rsaauthentication checkmail uselogin verifyreversemapping reversemappingcheck authorizedkeysfile2 useprivilegeseparation kerberostgtpassing afstokenpassing protocol'.split(' '),
};
/** Settings that only some systems add to OpenSSH. */
export const SSH_EXTRA: Record<string, string> = {
  usekeychain: 'Stores passphrases in the keychain. Only macOS knows this setting.', gssapikeyexchange: 'Key exchange with GSSAPI. Only patched versions know this setting, such as those of Debian, Ubuntu and Red Hat.', gssapitrustdns: 'Trusts DNS for GSSAPI names. Only patched versions know this setting.', debianbanner: 'Whether the greeting names the version of Debian. Only Debian and Ubuntu know this setting.',
};

/** What a value of a setting means. */
export const SSH_VALUES: Record<string, Record<string, string>> = {
  stricthostkeychecking: { yes: 'Only servers whose key is already known.', no: 'Accepts every new server without a question, and even changed keys with limits.', off: 'Accepts every new server without a question, and even changed keys with limits.', ask: 'Asks before a new server is accepted. This is the default.', 'accept-new': 'Accepts new servers without a question, but refuses changed keys.' },
  permitrootlogin: { yes: 'root may log in, also with a password.', no: 'root may not log in.', 'prohibit-password': 'root may log in, but not with a password. This is the default.', 'without-password': 'Old name of `prohibit-password`.', 'forced-commands-only': 'root may log in with a key only for commands that are set for this key.' },
  controlmaster: { yes: 'This connection is shared.', no: 'Does not share its own connection.', auto: 'Uses a shared connection, or starts one.', ask: 'Asks before another session joins.', autoask: 'Like `auto`, but asks before another session joins.' },
  requesttty: { yes: 'With a terminal, if the input is one.', no: 'Without a terminal.', force: 'Always with a terminal.', auto: 'With a terminal for a login, but not for a single command.' },
  sessiontype: { none: 'No command. Same as `-N`.', subsystem: 'A service of the server. Same as `-s`.', default: 'A shell or a command.' },
  gatewayports: { yes: 'Other computers can connect too.', no: 'Only the computer itself can connect.', clientspecified: 'The client chooses the address.' },
  allowtcpforwarding: { yes: 'All forwarding.', all: 'All forwarding.', no: 'No forwarding.', local: 'Only `-L` and `-D`.', remote: 'Only `-R`.' },
  addressfamily: { any: 'IPv4 and IPv6.', inet: 'Only IPv4.', inet6: 'Only IPv6.' },
  tunnel: { yes: 'With the normal mode, layer 3.', no: 'No tunnel.', 'point-to-point': 'Layer 3: IP packets.', ethernet: 'Layer 2: whole Ethernet frames.' },
  compression: { delayed: 'Old name for `yes`.' },
  proxyjump: { none: 'No jump host.' },
  controlpath: { none: 'No shared connection.' },
  identityagent: { none: 'No agent.' },
};

/** Conditions of `Match`. */
export const SSH_MATCH = {
  client: { all: 'Always true.', canonical: 'True when the file is read again after the host name was completed.', final: 'Reads the file a second time, and is true only then.', exec: 'True if this command succeeds on your computer.', localnetwork: 'Your computer is in one of these networks.', host: 'Host name, after `Hostname` was applied.', originalhost: 'Host name as you typed it.', tagged: 'Tag from `-P` or `Tag`.', command: 'Command for the server.', user: 'User name on the server.', localuser: 'User name on your computer.', version: 'Version of OpenSSH.', sessiontype: 'Kind of session: `shell`, `exec`, `subsystem` or `none`.' },
  server: { all: 'Always true.', 'invalid-user': 'The user does not exist.', user: 'User who logs in.', group: 'Group of the user.', host: 'Host name of the client.', address: 'Address of the client.', localaddress: 'Address of the server that the client uses.', localport: 'Port of the server that the client uses.', rdomain: 'Routing table of the connection.', version: 'Version of OpenSSH.' },
} as Record<'client' | 'server', Record<string, string>>;

const ALG: Record<string, string> = {
  cipher: '3des-cbc aes128-cbc aes192-cbc aes256-cbc aes128-ctr aes192-ctr aes256-ctr aes128-gcm@openssh.com aes256-gcm@openssh.com chacha20-poly1305@openssh.com',
  mac: 'hmac-sha1 hmac-sha1-96 hmac-sha2-256 hmac-sha2-512 hmac-md5 hmac-md5-96 umac-64@openssh.com umac-128@openssh.com hmac-sha1-etm@openssh.com hmac-sha1-96-etm@openssh.com hmac-sha2-256-etm@openssh.com hmac-sha2-512-etm@openssh.com hmac-md5-etm@openssh.com hmac-md5-96-etm@openssh.com umac-64-etm@openssh.com umac-128-etm@openssh.com',
  kex: 'diffie-hellman-group1-sha1 diffie-hellman-group14-sha1 diffie-hellman-group14-sha256 diffie-hellman-group16-sha512 diffie-hellman-group18-sha512 diffie-hellman-group-exchange-sha1 diffie-hellman-group-exchange-sha256 ecdh-sha2-nistp256 ecdh-sha2-nistp384 ecdh-sha2-nistp521 mlkem768nistp256-sha256 curve25519-sha256 curve25519-sha256@libssh.org sntrup761x25519-sha512 sntrup761x25519-sha512@openssh.com mlkem768x25519-sha256',
  sig: 'ssh-ed25519 ssh-ed25519-cert-v01@openssh.com sk-ssh-ed25519@openssh.com sk-ssh-ed25519-cert-v01@openssh.com ssh-mldsa44-ed25519@openssh.com ssh-mldsa44-ed25519-cert-v01@openssh.com ecdsa-sha2-nistp256 ecdsa-sha2-nistp256-cert-v01@openssh.com ecdsa-sha2-nistp384 ecdsa-sha2-nistp384-cert-v01@openssh.com ecdsa-sha2-nistp521 ecdsa-sha2-nistp521-cert-v01@openssh.com sk-ecdsa-sha2-nistp256@openssh.com sk-ecdsa-sha2-nistp256-cert-v01@openssh.com webauthn-sk-ecdsa-sha2-nistp256@openssh.com ssh-rsa ssh-rsa-cert-v01@openssh.com rsa-sha2-256 rsa-sha2-256-cert-v01@openssh.com rsa-sha2-512 rsa-sha2-512-cert-v01@openssh.com ssh-dss',
};
export const SSH_ALGORITHMS: Record<string, string[]> = Object.fromEntries(Object.entries(ALG).map(([k, v]) => [k, v.split(' ')]));
/** Methods that are too old for new servers. */
export const isWeak = (name: string) => /-cbc$|^arcfour|^hmac-(?:md5|sha1)|^diffie-hellman-group(?:1|14|-exchange)-sha1$|^ssh-(?:rsa|dss)(?:-cert|$)/.test(name);

/** Mount options of sshfs that are not settings of ssh. */
export const SSHFS_OPTIONS: Record<string, string> = {
  ro: 'Read only.', reconnect: 'Connects again after an interruption.', delay_connect: 'Connects only when the folder is first used.', sshfs_sync: 'Writes without delay. Slower.', no_readahead: 'Reads only what is asked for.', idmap: 'How user numbers are translated: `none`, `user` or `file`.', uidfile: 'File with user names and numbers.', gidfile: 'File with group names and numbers.', nomap: 'What happens with users that are not in the file.',
  ssh_command: 'Command to use instead of `ssh`.', sftp_server: 'Path of the SFTP server.', directport: 'Connects to this port without ssh, so without encryption.', passive: 'Uses standard input and output instead of the network.', disable_hardlink: 'No hard links.', transform_symlinks: 'Turns absolute links into relative ones.', contain_symlinks: 'Refuses links that leave the folder.', no_contain_symlinks: 'Allows links that leave the folder. Only for servers you trust.', follow_symlinks: 'Shows the targets of links as normal files.', no_check_root: 'Does not check whether the folder exists.', password_stdin: 'Reads the password from standard input.',
  dir_cache: 'Turns the cache for folders on or off.', dcache_timeout: 'How long the cache is valid, in seconds.', dcache_max_size: 'Size of the cache.', direct_io: 'Uses no cache for file contents.', allow_other: 'Lets other users of your computer use the folder.', default_permissions: 'Your system checks the permissions itself.', workaround: 'Works around problems of some servers.', port: 'Port of the server.',
};

/** Kinds of keys for `ssh-keygen -t`. */
export const KEY_TYPES: Record<string, string> = {
  ed25519: 'Ed25519: short, fast and safe. A good choice.', rsa: 'RSA: works also with old servers. Use at least 3072 bits.', ecdsa: 'ECDSA with a NIST curve.', 'ed25519-sk': 'Ed25519 key that needs a security key (FIDO).', 'ecdsa-sk': 'ECDSA key that needs a security key (FIDO).', 'ecdsa384-sk': 'ECDSA key with 384 bits that needs a security key (FIDO).', 'mldsa44-ed25519': 'Ed25519 together with ML-DSA, against future quantum computers. Needs a very new OpenSSH.', 'mldsa87-p384': 'ECDSA together with ML-DSA, against future quantum computers. Needs a very new OpenSSH.',
};
