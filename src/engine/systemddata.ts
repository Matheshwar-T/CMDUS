/** Settings of unit files, from the manual of systemd 263, in own words. Each line: name, type of the value, text.
 * Types: b yes/no, t time, n number, s size, % share, p paths, c command, u units, m mode, g signal, e NAME=value, k calendar, x text.
 * `b=x/y`: yes, no or one of these. `=x/y`: one of these. `+=x/y`: several of these. */
export interface Setting { name: string; type: string; choices: string[]; text: string }
const read = (t: string): Setting[] => t.trim().split('\n').map(l => { const [name, type, ...text] = l.split('|'), eq = type.indexOf('='); return { name, type: eq < 0 ? type : type.slice(0, eq + 1), choices: eq < 0 ? [] : type.slice(eq + 1).split('/'), text: text.join('|') }; });

const ACTIONS = '=none/reboot/reboot-force/reboot-immediate/poweroff/poweroff-force/poweroff-immediate/exit/exit-force/soft-reboot/soft-reboot-force/kexec/kexec-force/halt/halt-force/halt-immediate';
const JOBS = '=fail/replace/replace-irreversibly/isolate/flush/ignore-dependencies/ignore-requirements';
const LEVELS = '=emerg/alert/crit/err/warning/notice/info/debug/0/1/2/3/4/5/6/7';
const FAMILIES = '+=none/AF_UNIX/AF_LOCAL/AF_INET/AF_INET6/AF_NETLINK/AF_PACKET/AF_VSOCK/AF_BLUETOOTH/AF_CAN/AF_ALG/AF_XDP/AF_TIPC/AF_KEY/AF_QIPCRTR/AF_NFC';
const SPACES = 'b+=cgroup/ipc/net/mnt/pid/user/uts/time';

const CONDITIONS = `
PathExists|p|this path exists
PathExistsGlob|p|a path fits this pattern
PathIsDirectory|p|this path is a folder
PathIsSymbolicLink|p|this path is a symbolic link
PathIsMountPoint|p|something is mounted here
PathIsReadWrite|p|this place can be written
PathIsEncrypted|p|the disk of this path is encrypted
PathIsSocket|p|this path is a socket
DirectoryNotEmpty|p|this folder is not empty
FileNotEmpty|p|this file is not empty
FileIsExecutable|p|this file can be run
NeedsUpdate|p|this folder is older than the system and needs an update
FirstBoot|b|the computer starts for the first time
Architecture|=native/x86/x86-64/arm/arm64/arm-be/arm64-be/ppc/ppc-le/ppc64/ppc64-le/s390/s390x/ia64/parisc/parisc64/sparc/sparc64/mips/mips-le/mips64/mips64-le/alpha/sh/sh64/m68k/tilegx/cris/arc/arc-be/riscv32/riscv64/loongarch64|the processor is of this type
Firmware|x|the firmware is of this type, for example \`uefi\`
Virtualization|b=vm/container/qemu/kvm/amazon/zvm/vmware/microsoft/oracle/powervm/xen/bochs/uml/bhyve/qnx/apple/sre/openvz/lxc/lxc-libvirt/systemd-nspawn/docker/podman/rkt/wsl/proot/pouch/acrn/private-users|the system runs in a virtual machine or container of this type
Host|x|the computer has this name or machine ID
Fraction|x|the computer belongs to this share of all computers
KernelCommandLine|x|the kernel was started with this option
KernelVersion|x|the version of the kernel fits
Version|x|the version of systemd, the kernel or another part fits
Credential|x|systemd got a credential with this name
Security|x|this kind of protection is on, for example \`selinux\` or \`uefi-secureboot\`
Capability|x|systemd has this capability
ACPower|b|the computer has power from the socket
Memory|x|the computer has this much memory
CPUFeature|x|the processor has this feature
CPUs|x|the computer has this number of processors
Environment|x|systemd has this variable
User|x|systemd runs as this user
Group|x|systemd runs with this group
ControlGroupController|x|this controller for control groups is there
OSRelease|x|\`/etc/os-release\` has this value
MachineTag|x|the computer has this tag
MemoryPressure|x|the memory is not under more pressure than this
CPUPressure|x|the processors are not under more pressure than this
IOPressure|x|the disks are not under more pressure than this
KernelModuleLoaded|x|this kernel module is loaded`;
const conditions = read(CONDITIONS);

const UNIT = read(`
Description|x|Name of the unit for people, as \`systemctl status\` shows it.
Documentation|x|Addresses of the documentation.
Tags|x|Own labels for the unit.
SourcePath|p|File that this unit was made from.
Wants|u|Starts these units too. If one fails, this unit goes on.
Requires|u|Needs these units. They start too, and if one is stopped, this unit stops as well.
Requisite|u|Needs these units to run already. If not, the start fails at once.
BindsTo|u|Like \`Requires=\`, but this unit also stops if one of them ends by itself.
PartOf|u|Stops and restarts together with these units.
Upholds|u|Keeps these units running: it starts them again whenever they stop.
Conflicts|u|Cannot run together with these units. Starting one stops the other.
Before|u|Starts before these units, if they start at the same time.
After|u|Starts after these units, if they start at the same time. It does not start them.
OnFailure|u|Starts these units when this one fails.
OnSuccess|u|Starts these units when this one ends well.
PropagatesReloadTo|u|A reload of this unit reloads these units too.
ReloadPropagatedFrom|u|A reload of these units reloads this one too.
PropagatesStopTo|u|A stop of this unit stops these units too.
StopPropagatedFrom|u|A stop of these units stops this one too.
JoinsNamespaceOf|u|Shares the private network and \`/tmp\` with these units.
RequiresMountsFor|p|Needs the disks that hold these paths, and starts after they are mounted.
WantsMountsFor|p|Like \`RequiresMountsFor=\`, but goes on if a mount fails.
OnSuccessJobMode|${JOBS}|How the units of \`OnSuccess=\` are started.
OnFailureJobMode|${JOBS}|How the units of \`OnFailure=\` are started.
IgnoreOnIsolate|b|Whether the unit goes on when \`systemctl isolate\` stops the others.
StopWhenUnneeded|b|Whether the unit stops when nothing needs it any more.
RefuseManualStart|b|Whether the unit can only start as a dependency, not by hand.
RefuseManualStop|b|Whether nobody can stop the unit by hand.
AllowIsolate|b|Whether \`systemctl isolate\` may use this unit.
DefaultDependencies|b|Whether systemd adds the usual dependencies, such as a stop before the shutdown.
SurviveFinalKillSignal|b|Whether the processes survive the end of the shutdown, for \`soft-reboot\`.
CollectMode|=inactive/inactive-or-failed|When systemd forgets a unit that does not run.
FailureAction|${ACTIONS}|What the computer does when the unit fails.
SuccessAction|${ACTIONS}|What the computer does when the unit ends well.
FailureActionExitStatus|n|Exit code for a failure, with the action \`exit\`.
SuccessActionExitStatus|n|Exit code for a success, with the action \`exit\`.
JobTimeoutSec|t|Longest time for a start or stop, with the time in the queue.
JobRunningTimeoutSec|t|Longest time for a start or stop, from when it begins.
JobTimeoutAction|${ACTIONS}|What the computer does when that time is over.
JobTimeoutRebootArgument|x|Extra text for the restart in that case.
StartLimitIntervalSec|t|Time span for \`StartLimitBurst=\`. \`0\` turns the limit off.
StartLimitBurst|n|So many starts are allowed in this time span. After that, the unit counts as failed.
StartLimitAction|${ACTIONS}|What the computer does when there were too many starts.
RebootArgument|x|Extra text for a restart of the computer.
`);
for (const c of conditions) UNIT.push({ ...c, name: `Condition${c.name}`, text: `Starts only if ${c.text}. If not, the unit is skipped without an error.` }, ...(c.name === 'Firmware' ? [] : [{ ...c, name: `Assert${c.name}`, text: `Starts only if ${c.text}. If not, the start fails.` }]));

const EXEC = `
ExecSearchPath|p|Folders to look for programs in, with \`:\` between them.
WorkingDirectory|p|Folder that the program starts in. \`~\` is the home folder of the user. \`-\` in front allows a missing folder.
RootDirectory|p|This folder is \`/\` for the program.
RootImage|p|This disk image is \`/\` for the program.
RootImageOptions|x|Mount options for the disk image.
RootEphemeral|b|Whether the program works on a copy that is deleted at the end.
RootHash|x|Checksum that the disk image must have.
RootHashSignature|x|Signature of that checksum.
RootVerity|p|File with checksums of the disk image.
RootImagePolicy|x|Rules for the partitions of the disk image.
MountImagePolicy|x|Rules for the images of \`MountImages=\`.
ExtensionImagePolicy|x|Rules for the images of \`ExtensionImages=\`.
RootMStack|p|Folder with layers that together are \`/\` for the program.
MountAPIVFS|b|Whether \`/proc\`, \`/sys\` and \`/dev\` are there, with a root folder of its own.
BindLogSockets|b|Whether the program can reach the log, with a root folder of its own.
ProtectProc|=noaccess/invisible/ptraceable/default|Which processes of others the program sees in \`/proc\`.
ProcSubset|=all/pid|\`pid\` hides everything in \`/proc\` except processes.
BindPaths|p|Makes these paths visible to the program, also under another name as \`from:to\`.
BindReadOnlyPaths|p|Like \`BindPaths=\`, but only for reading.
MountImages|p|Mounts these disk images for the program, as \`image:place\`.
ExtensionImages|p|Lays these disk images over \`/usr\` and \`/opt\`.
ExtensionDirectories|p|Lays these folders over \`/usr\` and \`/opt\`.
User|x|The program runs as this user. Without it, services of the system run as \`root\`.
Group|x|The program runs with this group.
DynamicUser|b|Whether systemd makes up a user that exists only while the service runs.
SupplementaryGroups|x|Further groups of the program.
SetLoginEnvironment|b|Whether \`HOME\`, \`LOGNAME\` and \`SHELL\` are set.
PAMName|x|Opens a login session with these PAM rules.
CapabilityBoundingSet|x|The program can never have more capabilities than these. \`~\` in front takes these away instead.
AmbientCapabilities|x|The program gets these capabilities even without \`root\`, for example \`CAP_NET_BIND_SERVICE\` for ports below 1024.
NoNewPrivileges|b|Whether the program can never get more rights, for example with \`sudo\`.
SecureBits|+=keep-caps/keep-caps-locked/no-setuid-fixup/no-setuid-fixup-locked/noroot/noroot-locked/no-cap-ambient-raise/no-cap-ambient-raise-locked/exec-restrict-file/exec-restrict-file-locked/exec-deny-interactive/exec-deny-interactive-locked|Special rules of the kernel for capabilities.
SELinuxContext|x|Label of the program for SELinux.
AppArmorProfile|x|Profile of AppArmor for the program.
SmackProcessLabel|x|Label of the program for SMACK.
LimitCPU|l|Longest time on the processor.
LimitFSIZE|l|Largest file that the program can write.
LimitDATA|l|Largest data memory of a process.
LimitSTACK|l|Largest stack of a process.
LimitCORE|l|Largest memory image after a crash. \`0\` turns it off.
LimitRSS|l|Has no effect in Linux today. Use \`MemoryMax=\`.
LimitNOFILE|l|So many files and connections can be open at once. \`soft:hard\` sets both limits.
LimitAS|l|Largest address space of a process.
LimitNPROC|l|So many processes can the user have in total. \`TasksMax=\` counts for the service instead.
LimitMEMLOCK|l|So much memory can stay locked, without swap.
LimitLOCKS|l|Largest number of file locks.
LimitSIGPENDING|l|So many signals can wait.
LimitMSGQUEUE|l|Largest size of message queues.
LimitNICE|l|Highest priority that the program can give itself.
LimitRTPRIO|l|Highest realtime priority.
LimitRTTIME|l|Longest time on the processor without a break, for realtime.
UMask|m|Rights that new files do not get, for example \`0027\`.
CoredumpFilter|x|Which kinds of memory a memory image contains.
KeyringMode|=inherit/private/shared|Keys of the kernel that the program sees.
OOMScoreAdjust|n|From \`-1000\` (never end this program when memory runs out) to \`1000\` (end it first).
TimerSlackNSec|t|How exact timers of the program are.
Personality|=native/x86/x86-64/arm/arm64/ppc/ppc-le/ppc64/ppc64-le/s390/s390x|Type of processor that the program is told.
IgnoreSIGPIPE|b|Whether the program ignores SIGPIPE.
Nice|n|Priority from \`-20\` (high) to \`19\` (low).
CPUSchedulingPolicy|=other/batch/idle/fifo/rr/ext|How the kernel shares out the processor to the program.
CPUSchedulingPriority|n|Priority for the policies \`fifo\` and \`rr\`.
CPUSchedulingResetOnFork|b|Whether child processes go back to the normal priority.
CPUAffinity|x|Processors that the program may use, for example \`0-3\`.
NUMAPolicy|=default/preferred/bind/interleave/local/preferred-many/weighted-interleave|How memory is spread over several processors.
NUMAMask|x|Memory nodes for \`NUMAPolicy=\`.
IOSchedulingClass|=realtime/best-effort/idle/0/1/2/3|Priority class for the disk. \`idle\` works only when nobody else does.
IOSchedulingPriority|n|Priority for the disk, from \`0\` (high) to \`7\` (low).
ProtectSystem|b=full/strict|Makes the system read-only for the program.
ProtectHome|b=read-only/tmpfs|Hides the home folders from the program.
RuntimeDirectory|d|Creates this folder in \`/run\` and deletes it at the end.
StateDirectory|d|Creates this folder in \`/var/lib\`, for data that stays.
CacheDirectory|d|Creates this folder in \`/var/cache\`.
LogsDirectory|d|Creates this folder in \`/var/log\`.
ConfigurationDirectory|d|Creates this folder in \`/etc\`.
RuntimeDirectoryMode|m|Permissions of \`RuntimeDirectory=\`.
StateDirectoryMode|m|Permissions of \`StateDirectory=\`.
CacheDirectoryMode|m|Permissions of \`CacheDirectory=\`.
LogsDirectoryMode|m|Permissions of \`LogsDirectory=\`.
ConfigurationDirectoryMode|m|Permissions of \`ConfigurationDirectory=\`.
StateDirectoryQuota|s|Largest size of \`StateDirectory=\`.
CacheDirectoryQuota|s|Largest size of \`CacheDirectory=\`.
LogsDirectoryQuota|s|Largest size of \`LogsDirectory=\`.
StateDirectoryAccounting|b|Whether the size of \`StateDirectory=\` is measured.
CacheDirectoryAccounting|b|Whether the size of \`CacheDirectory=\` is measured.
LogsDirectoryAccounting|b|Whether the size of \`LogsDirectory=\` is measured.
RuntimeDirectoryPreserve|b=restart|Whether \`RuntimeDirectory=\` stays after the end. \`restart\` keeps it only during a restart.
TimeoutCleanSec|t|Longest time for \`systemctl clean\`.
ReadWritePaths|p|The program may write here, even if \`ProtectSystem=\` forbids the rest.
ReadOnlyPaths|p|The program can only read here.
InaccessiblePaths|p|The program cannot see these paths.
ExecPaths|p|Programs may be run from here, even if \`NoExecPaths=\` forbids the rest.
NoExecPaths|p|No program can be run from here.
TemporaryFileSystem|p|Puts an empty folder in memory at this place.
PrivateTmp|b=disconnected|Whether the program gets a \`/tmp\` of its own that others do not see.
PrivateDevices|b|Whether the program sees no real devices such as disks.
PrivateNetwork|b|Whether the program has no network, only itself (\`lo\`).
PrivateIPC|b|Whether the program cannot share memory with others.
PrivatePIDs|b|Whether the program sees only its own processes.
PrivateUsers|b=self/identity/full/managed|Whether the program sees only a few users, and has no rights outside.
PrivateMounts|b|Whether mounts of the program stay invisible to others.
PrivateBPF|b|Whether the program gets its own folder for BPF.
UserNamespacePath|p|Joins this user namespace.
NetworkNamespacePath|p|Joins this network namespace, for example from \`ip netns\`.
IPCNamespacePath|p|Joins this namespace for shared memory.
MemoryKSM|b|Whether the kernel joins equal parts of the memory.
MemoryTHP|=inherit/disable/madvise/system|Whether the kernel uses large memory pages.
ProtectHostname|x|Whether the program cannot change the name of the computer.
ProtectClock|b|Whether the program cannot set the clock.
ProtectKernelTunables|b|Whether the program cannot change settings of the kernel in \`/proc/sys\` and \`/sys\`.
ProtectKernelModules|b|Whether the program cannot load kernel modules.
ProtectKernelLogs|b|Whether the program cannot read the log of the kernel.
ProtectControlGroups|b=private/strict|Whether the program cannot change control groups.
RestrictAddressFamilies|${FAMILIES}|The program can use only these kinds of connections. \`~\` in front forbids these instead.
RestrictFileSystems|x|The program can open files only on these file systems.
RestrictNamespaces|${SPACES}|Whether the program cannot make namespaces, as containers do. Names allow only these.
DelegateNamespaces|${SPACES}|Namespaces that the program manages itself.
IOUringFilter|x|Operations of \`io_uring\` that the program can use.
BPFDelegateCommands|x|BPF commands that the program can use.
BPFDelegateMaps|x|BPF maps that the program can use.
BPFDelegatePrograms|x|BPF programs that the program can use.
BPFDelegateAttachments|x|Places where the program can attach BPF.
LockPersonality|b|Whether the program cannot pretend to run on another kind of Linux.
MemoryDenyWriteExecute|b|Whether memory cannot be writable and executable at once. It breaks programs that make code while they run, such as Node.js and Java.
RestrictRealtime|b|Whether the program cannot get realtime priority.
RestrictSUIDSGID|b|Whether the program cannot make files that run with the rights of their owner.
RemoveIPC|b|Whether shared memory of the user is deleted at the end.
MountFlags|=shared/slave/private|Which mounts the program and the system share.
SystemCallFilter|x|The program can use only these system calls. \`@name\` is a group, \`~\` in front forbids these instead.
SystemCallErrorNumber|x|Error for a forbidden system call, for example \`EPERM\`. Without it, the program is ended.
SystemCallArchitectures|x|System calls only for these processors. \`native\` is the one of the system.
SystemCallLog|x|Writes these system calls to the log.
Environment|e|Sets variables for the program.
EnvironmentFile|p|Reads variables from this file. \`-\` in front allows a missing file.
PassEnvironment|v|Passes these variables of systemd on to the program.
UnsetEnvironment|v|Removes these variables.
StandardInput|x|Where the input of the program comes from.
StandardOutput|x|Where the output of the program goes.
StandardError|x|Where the error output of the program goes.
StandardInputText|x|Text for the input, with \`StandardInput=data\`.
StandardInputData|x|The same as Base64.
LogLevelMax|${LEVELS}|Writes only this level and worse ones to the log.
LogExtraFields|e|Adds these fields to each log entry.
LogRateLimitIntervalSec|t|Time span for \`LogRateLimitBurst=\`.
LogRateLimitBurst|n|So many log lines are kept in this time span. More are dropped.
LogFilterPatterns|x|Writes only messages that fit this pattern. \`~\` in front drops them instead.
LogNamespace|x|Writes to a log of its own. \`journalctl --namespace=name\` reads it.
SyslogIdentifier|x|Name of the program in the log. \`journalctl -t name\` finds it.
SyslogFacility|=kern/user/mail/daemon/auth/syslog/lpr/news/uucp/cron/authpriv/ftp/local0/local1/local2/local3/local4/local5/local6/local7|Group of the entries in the log.
SyslogLevel|${LEVELS}|Level of the entries in the log.
SyslogLevelPrefix|b|Whether \`<3>\` at the start of a line sets the level.
TTYPath|p|Terminal for \`tty\`.
TTYReset|b|Whether the terminal is reset before and after.
TTYVHangup|b|Whether others are disconnected from the terminal.
TTYRows|n|Rows of the terminal.
TTYColumns|n|Columns of the terminal.
TTYVTDisallocate|b|Whether the terminal is cleared before and after.
LoadCredential|x|Passes this secret file on to the program, as \`name:path\`. The program finds it in \`$CREDENTIALS_DIRECTORY\`.
LoadCredentialEncrypted|x|Like \`LoadCredential=\`, for files that \`systemd-creds\` has encrypted.
ImportCredential|x|Passes secrets on that systemd has, by name.
SetCredential|x|Passes this text on as a secret, as \`name:text\`. Others can read it in the unit file.
SetCredentialEncrypted|x|Like \`SetCredential=\`, but encrypted.
UtmpIdentifier|x|Four letters for the list of logins.
UtmpMode|=init/login/user|Kind of entry in the list of logins.
ReadWriteDirectories|p|Old name of \`ReadWritePaths=\`.
ReadOnlyDirectories|p|Old name of \`ReadOnlyPaths=\`.
InaccessibleDirectories|p|Old name of \`InaccessiblePaths=\`.
`;
const KILL = `
KillMode|=control-group/mixed/process/none|Which processes end at the stop.
KillSignal|g|Signal for the stop. The default is SIGTERM.
RestartKillSignal|g|Signal for the stop in a restart.
SendSIGHUP|b|Whether SIGHUP follows at once, for shells.
SendSIGKILL|b|Whether systemd ends the rest by force after \`TimeoutStopSec=\`.
FinalKillSignal|g|Signal for that. The default is SIGKILL.
WatchdogSignal|g|Signal when the service does not answer. The default is SIGABRT.
`;
const RESOURCES = `
Slice|u|Puts the unit into this slice, to share limits with others.
CPUWeight|x|Share of the processor from \`1\` to \`10000\`, compared with others. The default is \`100\`.
StartupCPUWeight|x|The same, only during the start and the shutdown.
CPUQuota|%|Largest use of the processor. \`100%\` is one whole core, \`200%\` two.
CPUQuotaPeriodSec|t|How often \`CPUQuota=\` is counted anew.
AllowedCPUs|x|Processors that the unit may use, for example \`0-3\`.
StartupAllowedCPUs|x|The same, only during the start and the shutdown.
AllowedMemoryNodes|x|Memory nodes that the unit may use.
StartupAllowedMemoryNodes|x|The same, only during the start and the shutdown.
CPUSetPartition|=member/root/isolated|How exclusively the processors belong to the unit.
MemoryAccounting|b|Whether the use of memory is measured.
MemoryMin|s|This memory is never taken away from the unit.
MemoryLow|s|This memory is taken away only if there is no other.
StartupMemoryLow|s|The same, only during the start and the shutdown.
MemoryHigh|s|Above this, the unit is slowed down and loses memory.
StartupMemoryHigh|s|The same, only during the start and the shutdown.
MemoryMax|s|Hard limit for memory. Above this, the kernel ends processes of the unit.
StartupMemoryMax|s|The same, only during the start and the shutdown.
MemorySwapMax|s|Largest use of swap.
StartupMemorySwapMax|s|The same, only during the start and the shutdown.
MemoryZSwapMax|s|Largest use of compressed swap.
StartupMemoryZSwapMax|s|The same, only during the start and the shutdown.
MemoryZSwapWriteback|b|Whether compressed swap can go to the disk.
TasksAccounting|b|Whether processes and threads are counted.
TasksMax|x|Largest number of processes and threads.
IOAccounting|b|Whether the use of disks is measured.
IOWeight|n|Share of the disk from \`1\` to \`10000\`, compared with others. The default is \`100\`.
StartupIOWeight|n|The same, only during the start and the shutdown.
IODeviceWeight|x|The same for one disk, as \`path number\`.
IOReadBandwidthMax|x|Reads at most so many bytes per second from a disk, as \`path size\`.
IOWriteBandwidthMax|x|Writes at most so many bytes per second to a disk, as \`path size\`.
IOReadIOPSMax|x|Reads at most so many times per second, as \`path number\`.
IOWriteIOPSMax|x|Writes at most so many times per second, as \`path number\`.
IODeviceLatencyTargetSec|x|Longest delay that the disk should have, as \`path time\`.
IPAccounting|b|Whether the network traffic is measured.
IPAddressAllow|x|Allows traffic with these addresses.
IPAddressDeny|x|Forbids traffic with these addresses. \`any\` is everything that \`IPAddressAllow=\` does not allow.
SocketBindAllow|x|Allows the program to listen on these ports, for example \`tcp:443\`.
SocketBindDeny|x|Forbids the program to listen on these ports.
RestrictNetworkInterfaces|x|The program can use only these network interfaces.
BindNetworkInterface|x|All connections of the program use this network interface.
NFTSet|x|Adds the unit to a list of the firewall nftables.
IPIngressFilterPath|p|BPF program that filters incoming traffic.
IPEgressFilterPath|p|BPF program that filters outgoing traffic.
BPFProgram|x|BPF program for the unit.
DeviceAllow|x|Allows this device. \`r\` is reading, \`w\` writing, \`m\` creating.
DevicePolicy|=auto/closed/strict|Which devices are allowed without \`DeviceAllow=\`.
Delegate|x|Whether the unit manages its own control groups, as container programs do.
DelegateSubgroup|x|Control group below the unit for its processes.
DisableControllers|x|Controllers that units below cannot use.
ManagedOOMSwap|=auto/kill|Whether \`systemd-oomd\` can end the unit when the swap is full.
ManagedOOMMemoryPressure|=auto/kill|Whether \`systemd-oomd\` can end the unit when memory is short.
ManagedOOMMemoryPressureLimit|%|Pressure from which that happens.
ManagedOOMMemoryPressureDurationSec|t|How long the pressure must last.
ManagedOOMPreference|=none/avoid/omit|Whether \`systemd-oomd\` spares the unit.
OOMRules|x|Names of rules for \`systemd-oomd\`.
MemoryPressureWatch|b=auto/skip|Whether the program is told when memory is short.
MemoryPressureThresholdSec|t|From when on it is told.
CPUPressureWatch|b=auto/skip|Whether the program is told when the processor is short.
CPUPressureThresholdSec|t|From when on it is told.
IOPressureWatch|b=auto/skip|Whether the program is told when the disks are slow.
IOPressureThresholdSec|t|From when on it is told.
CoredumpReceive|b|Whether a container gets its own crashes.
`;
const SERVICE = `
Type|=simple/exec/forking/oneshot/dbus/notify/notify-reload/idle|How systemd knows that the service has started.
ExitType|=main/cgroup|Whether the service ends with its main process or with the last one.
RemainAfterExit|b|Whether the service counts as active after its program has ended.
GuessMainPID|b|Whether systemd guesses the main process, with \`Type=forking\`.
PIDFile|p|File with the number of the main process, for \`Type=forking\`.
BusName|x|Name on D-Bus, for \`Type=dbus\`.
ExecStart|c|Program of the service.
ExecStartPre|c|Runs before \`ExecStart=\`. If it fails, the service does not start.
ExecStartPost|c|Runs after the start.
ExecCondition|c|Runs first. With an exit code from 1 to 254, the service is skipped without an error.
ExecReload|c|Runs for \`systemctl reload\`.
ExecReloadPost|c|Runs after a reload.
ExecStop|c|Runs for the stop. Without it, the program gets a signal.
ExecStopPost|c|Runs after the end, also after a crash.
RestartSec|t|Pause before a restart. The default is 100 ms.
RestartSteps|n|The pause grows in so many steps up to \`RestartMaxDelaySec=\`.
RestartMaxDelaySec|t|Longest pause before a restart.
RestartRandomizedDelaySec|t|Adds a random time up to this to the pause.
TimeoutStartSec|t|Longest time for the start. After that, it counts as failed.
TimeoutStopSec|t|Longest time for the stop. After that, the processes are ended by force.
TimeoutAbortSec|t|Longest time for the end after the watchdog.
TimeoutSec|t|Sets \`TimeoutStartSec=\` and \`TimeoutStopSec=\`.
TimeoutStartFailureMode|=terminate/abort/kill|How the program ends if the start takes too long.
TimeoutStopFailureMode|=terminate/abort/kill|How the program ends if the stop takes too long.
RuntimeMaxSec|t|Longest time that the service can run. After that, it counts as failed.
RuntimeRandomizedExtraSec|t|Adds a random time up to this.
WatchdogSec|t|The service must report in this time that it is alive.
Restart|=no/always/on-success/on-failure/on-abnormal/on-abort/on-watchdog|When systemd starts the service again by itself.
RestartMode|=normal/direct/debug|Whether other units notice the restart.
SuccessExitStatus|q|These exit codes and signals count as success too.
RestartPreventExitStatus|q|No restart after these exit codes and signals.
RestartForceExitStatus|q|Always a restart after these exit codes and signals.
RootDirectoryStartOnly|b|Whether \`RootDirectory=\` counts only for \`ExecStart=\`.
NonBlocking|b|Whether the sockets from systemd do not block.
NotifyAccess|=none/main/exec/all|Which processes can report the state of the service.
Sockets|u|Sockets that the service gets.
FileDescriptorStoreMax|n|So many open files can the service leave with systemd.
FileDescriptorStorePreserve|b=restart/on-success|Whether systemd keeps these files after the end.
LUOSession|x|Names of sessions that survive a change of the kernel.
USBFunctionDescriptors|p|File for USB devices that this computer imitates.
USBFunctionStrings|p|File with texts for these devices.
OOMPolicy|=continue/stop/kill|What happens when the kernel has ended a process because memory ran out.
OpenFile|x|Opens this file for the program, as \`path:name:options\`.
ReloadSignal|g|Signal for a reload with \`Type=notify-reload\`. The default is SIGHUP.
RefreshOnReload|x|What a reload reads again: \`extensions\` or \`credentials\`.
`;
const SOCKET = `
ListenStream|a|Listens here for connections: port, address with port, or path of a socket.
ListenDatagram|a|Listens here for single packets (UDP): port, address with port, or path.
ListenSequentialPacket|p|Listens on this socket for packets in order.
ListenFIFO|p|Listens on this named pipe.
ListenSpecial|p|Listens on this device or special file.
ListenNetlink|x|Listens to messages of the kernel.
ListenMessageQueue|x|Listens on this message queue.
ListenUSBFunction|p|Listens as an imitated USB device.
SocketProtocol|=udplite/sctp/mptcp|Protocol instead of TCP or UDP.
BindIPv6Only|=default/both/ipv6-only|Whether an IPv6 address also takes IPv4.
Backlog|n|So many connections can wait.
BindToDevice|x|Listens only on this network interface.
SocketUser|x|Owner of the socket file.
SocketGroup|x|Group of the socket file.
SocketMode|m|Permissions of the socket file. The default is \`0666\`.
DirectoryMode|m|Permissions of folders that are created for it.
Accept|b|Whether each connection starts a service of its own. It needs a template \`name@.service\`.
Writable|b|Whether the special file is opened for writing too.
FlushPending|b|Whether waiting data is dropped after the service has ended.
MaxConnections|n|So many services run at once, with \`Accept=yes\`.
MaxConnectionsPerSource|n|So many of them for one address.
KeepAlive|b|Whether quiet connections are checked.
KeepAliveTimeSec|t|Quiet time before the first check.
KeepAliveIntervalSec|t|Time between two checks.
KeepAliveProbes|n|After so many checks without an answer, the connection ends.
NoDelay|b|Whether small packets are sent at once.
Priority|n|Priority of the packets.
DeferAcceptSec|t|Starts the service only when data arrives, not with the connection.
ReceiveBuffer|s|Buffer for receiving.
SendBuffer|s|Buffer for sending.
IPTOS|x|Type of service in the packets.
IPTTL|n|So many routers can the packets pass.
Mark|n|Mark for the firewall.
ReusePort|b|Whether several programs can use this port.
SmackLabel|x|Label for SMACK.
SmackLabelIPIn|x|Label for incoming packets.
SmackLabelIPOut|x|Label for outgoing packets.
XAttrEntryPoint|x|Extra attribute of the socket file.
XAttrListen|x|Extra attribute of the listening socket.
XAttrAccept|x|Extra attribute of the connections.
SELinuxContextFromNet|b|Whether the label for SELinux comes from the other side.
PipeSize|s|Buffer of the named pipe.
MessageQueueMaxMessages|n|So many messages fit into the queue.
MessageQueueMessageSize|s|Largest message.
FreeBind|b|Whether an address can be used before it exists.
Transparent|b|Whether foreign addresses can be used, for a proxy.
Broadcast|b|Whether packets can go to all.
PassCredentials|b|Whether the service learns the user of the sender.
PassPIDFD|b|Whether the service learns the process of the sender.
PassSecurity|b|Whether the service learns the label of the sender.
PassPacketInfo|b|Whether the service learns details of each packet.
AcceptFileDescriptors|b|Whether the other side can send open files.
Timestamping|=off/us/usec/μs/ns/nsec|Whether packets get a time.
TCPCongestion|x|How TCP reacts to a full line, for example \`bbr\`.
ExecStartPre|c|Runs before the socket is opened.
ExecStartPost|c|Runs after the socket is open.
ExecStopPre|c|Runs before the socket is closed.
ExecStopPost|c|Runs after the socket is closed.
TimeoutSec|t|Longest time for these commands.
Service|u|Service to start. Without it, the one with the same name.
RemoveOnStop|b|Whether the socket file is deleted at the stop.
Symlinks|p|Further names for the socket file.
FileDescriptorName|x|Name of the socket for the program.
TriggerLimitIntervalSec|t|Time span for \`TriggerLimitBurst=\`.
TriggerLimitBurst|n|After so many starts in this time span, the socket fails.
PollLimitIntervalSec|t|Time span for \`PollLimitBurst=\`.
PollLimitBurst|n|After so many events in this time span, the socket pauses.
DeferTrigger|b=patient|Whether the socket waits when the service cannot start yet.
DeferTriggerMaxSec|t|Longest time to wait.
PassFileDescriptorsToExec|b|Whether the commands get the sockets too.
`;
const TIMER = `
OnCalendar|k|Runs at these times.
OnActiveSec|t|Runs this long after the start of the timer.
OnBootSec|t|Runs this long after the boot.
OnStartupSec|t|Runs this long after the start of systemd. For \`--user\`, that is the first login.
OnUnitActiveSec|t|Runs again this long after the last start of the unit.
OnUnitInactiveSec|t|Runs again this long after the last end of the unit.
AccuracySec|t|Can be late by this much, to save power. The default is one minute.
RandomizedDelaySec|t|Adds a random delay up to this, so that not all computers start at once.
FixedRandomDelay|b|Whether this delay stays the same each time.
RandomizedOffsetSec|t|Moves all times by a fixed, random time up to this.
DeferReactivation|b|Whether the next time counts from the end of the unit.
OnClockChange|b|Whether it runs when the clock is set.
OnTimezoneChange|b|Whether it runs when the time zone changes.
Unit|u|Unit to start. Without it, the service with the same name.
Persistent|b|Whether a missed run is made up after the start of the computer. It works with \`OnCalendar=\`.
WakeSystem|b|Whether the timer wakes the computer up.
RemainAfterElapse|b|Whether the timer stays loaded after its last run.
`;
const PATH = `
PathExists|p|Starts the unit when this path exists.
PathExistsGlob|p|Starts the unit when a path fits this pattern.
PathChanged|p|Starts the unit when this file was changed and closed.
PathModified|p|Starts the unit at every write to this file.
DirectoryNotEmpty|p|Starts the unit when something is in this folder.
Unit|u|Unit to start. Without it, the service with the same name.
MakeDirectory|b|Whether missing folders are created.
DirectoryMode|m|Permissions of these folders.
TriggerLimitIntervalSec|t|Time span for \`TriggerLimitBurst=\`.
TriggerLimitBurst|n|So many starts are allowed in this time span.
`;
const MOUNT = `
What|p|Disk, partition or address to mount.
Where|p|Folder where it appears. The name of the unit must fit to it.
Type|x|File system, for example \`ext4\` or \`nfs\`.
Options|x|Mount options, with commas between.
SloppyOptions|b|Whether unknown options are allowed.
LazyUnmount|b|Whether the mount goes away at once, even if it is in use.
ReadWriteOnly|b|Whether it fails instead of falling back to read-only.
ForceUnmount|b|Whether the end is forced, for example for lost network disks.
DirectoryMode|m|Permissions of the folder if it is created.
TimeoutSec|t|Longest time for the mount.
`;
const AUTOMOUNT = `
Where|p|Folder that is mounted at the first use.
ExtraOptions|x|Further mount options.
DirectoryMode|m|Permissions of the folder if it is created.
TimeoutIdleSec|t|Unmounts after this time without use.
`;
const SWAP = `
What|p|Partition or file for swap.
Priority|n|Swap with a higher number is used first.
Options|x|Options, for example \`discard\`.
TimeoutSec|t|Longest time for the start.
`;
const SLICE = `
ConcurrencyHardMax|n|So many units can run in this slice. More fail.
ConcurrencySoftMax|n|So many units can run in this slice. More wait.
ActivatingConcurrencyMax|n|So many units can start at once in this slice.
`;
const SCOPE = `
OOMPolicy|=continue/stop/kill|What happens when the kernel has ended a process because memory ran out.
RuntimeMaxSec|t|Longest time that the scope can run.
RuntimeRandomizedExtraSec|t|Adds a random time up to this.
TimeoutStopSec|t|Longest time for the stop.
`;
const INSTALL = `
WantedBy|u|After \`systemctl enable\`, these units start this one. \`multi-user.target\` means at boot.
RequiredBy|u|After \`systemctl enable\`, these units need this one.
UpheldBy|u|After \`systemctl enable\`, these units keep this one running.
Alias|u|Further names of the unit after \`systemctl enable\`.
Also|u|Units that are enabled and disabled together with this one.
DefaultInstance|x|Name to use when a template is enabled without a name.
`;

/** Sections of unit files: what they are for, and their settings. */
export const SECTIONS: Record<string, { text: string; settings: Map<string, Setting> }> = Object.fromEntries((([
  ['Unit', 'What the unit is, and how it depends on others.', UNIT],
  ['Service', 'The program: how it starts, stops and what it may do.', [...read(SERVICE), ...read(EXEC), ...read(KILL), ...read(RESOURCES)]],
  ['Socket', 'Where systemd listens. It starts the service when somebody connects.', [...read(SOCKET), ...read(EXEC), ...read(KILL), ...read(RESOURCES)]],
  ['Timer', 'When the timer starts its unit.', read(TIMER)],
  ['Path', 'Files and folders to watch.', read(PATH)],
  ['Mount', 'A disk or a network folder to mount.', [...read(MOUNT), ...read(EXEC), ...read(KILL), ...read(RESOURCES)]],
  ['Automount', 'A folder that is mounted at the first use.', read(AUTOMOUNT)],
  ['Swap', 'Swap space on a disk.', [...read(SWAP), ...read(EXEC), ...read(KILL), ...read(RESOURCES)]],
  ['Slice', 'Limits for a group of units.', [...read(SLICE), ...read(RESOURCES)]],
  ['Scope', 'Limits for programs that were not started by systemd.', [...read(SCOPE), ...read(KILL), ...read(RESOURCES)]],
  ['Install', 'What `systemctl enable` does. Without this section, the unit cannot be enabled.', read(INSTALL)],
]) as [string, string, Setting[]][]).map(([n, text, list]) => [n, { text, settings: new Map(list.map(s => [s.name, s])) }]));

/** Old names, and what to write today. An empty text: it has no effect any more. */
export const OLD: Record<string, string> = {
  BindTo: 'BindsTo', PropagateReloadTo: 'PropagatesReloadTo', PropagateReloadFrom: 'ReloadPropagatedFrom', RequiresOverridable: 'Requires', RequisiteOverridable: 'Requisite', OnFailureIsolate: 'OnFailureJobMode', IgnoreOnSnapshot: '', StartLimitInterval: 'StartLimitIntervalSec',
  PermissionsStartOnly: '', SysVStartPriority: '', BusPolicy: '', Capabilities: '', CPUAccounting: '', CPUShares: 'CPUWeight', StartupCPUShares: 'StartupCPUWeight', MemoryLimit: 'MemoryMax', DefaultMemoryMin: '', DefaultMemoryLow: '', DefaultStartupMemoryLow: '', NetClass: '',
  BlockIOAccounting: 'IOAccounting', BlockIOWeight: 'IOWeight', StartupBlockIOWeight: 'StartupIOWeight', BlockIODeviceWeight: 'IODeviceWeight', BlockIOReadBandwidth: 'IOReadBandwidthMax', BlockIOWriteBandwidth: 'IOWriteBandwidthMax',
};

/** What a value means, for settings where the word alone does not tell. */
export const VALUES: Record<string, Record<string, string>> = {
  Type: { simple: 'Started as soon as the process exists, even if the program is missing.', exec: 'Started when the program really runs.', forking: 'The program goes to the background itself, and its first process ends.', oneshot: 'The program does one thing and ends. Units after this one wait until then.', dbus: 'Started when the name from `BusName=` appears on D-Bus.', notify: 'The program reports that it is ready. It must be made for this.', 'notify-reload': 'Like `notify`, and the program also reads its settings again after a signal.', idle: 'Like `simple`, but waits up to five seconds until other jobs are done.' },
  Restart: { no: 'Never.', always: 'After every end, except `systemctl stop`.', 'on-success': 'Only after a normal end.', 'on-failure': 'After an error code, a crash or a timeout, but not after a normal end.', 'on-abnormal': 'After a crash or a timeout, but not after an error code.', 'on-abort': 'Only after a crash.', 'on-watchdog': 'Only when the service did not answer in time.' },
  RestartMode: { normal: 'Other units notice the end and the start.', direct: 'Other units do not notice the restart.', debug: 'Like `normal`, but the new start writes more to the log.' },
  KillMode: { 'control-group': 'All processes of the unit.', mixed: 'The main process gets the first signal, the others only the last one.', process: 'Only the main process. Others stay behind.', none: 'None. Only `ExecStop=` runs. Not recommended.' },
  ProtectSystem: { yes: '`/usr` and `/boot` are read-only.', full: '`/usr`, `/boot` and `/etc` are read-only.', strict: 'Everything is read-only, except `/dev`, `/proc`, `/sys` and what `ReadWritePaths=` or `StateDirectory=` allow.', no: 'No protection.' },
  ProtectHome: { yes: '`/home`, `/root` and `/run/user` look empty.', 'read-only': 'The home folders can only be read.', tmpfs: 'The home folders are empty and only in memory.', no: 'No protection.' },
  StandardInput: { null: 'No input.', tty: 'A terminal.', 'tty-force': 'A terminal, even if another program uses it.', 'tty-fail': 'A terminal. The start fails if another program uses it.', 'tty-graceful': 'A terminal, if there is one.', data: 'Text from `StandardInputText=`.', socket: 'The connection of the socket.' },
  StandardOutput: { inherit: 'The same as the input.', null: 'Nowhere.', tty: 'A terminal.', journal: 'The log. `journalctl -u name` shows it.', kmsg: 'The log of the kernel.', 'journal+console': 'The log and the screen of the computer.', 'kmsg+console': 'The log of the kernel and the screen.', socket: 'The connection of the socket.' },
  ExitType: { main: 'Ends with the main process.', cgroup: 'Ends with the last process.' },
  OOMPolicy: { continue: 'The service goes on without this process.', stop: 'The service is stopped.', kill: 'All processes of the service are ended at once.' },
  NotifyAccess: { none: 'Nobody.', main: 'Only the main process.', exec: 'Processes from the `Exec…=` lines.', all: 'All processes of the service, also helpers such as `systemd-notify`.' },
  DevicePolicy: { auto: 'All, unless there is a `DeviceAllow=`.', closed: 'Only harmless ones such as `/dev/null`.', strict: 'None.' },
  PrivateTmp: { disconnected: 'Its own `/tmp`, only in memory.' },
  CollectMode: { inactive: 'When it has ended without an error.', 'inactive-or-failed': 'After an error too.' },
};

/** Placeholders that systemd replaces in unit files. */
export const SPECIFIERS: Record<string, string> = {
  a: 'type of the processor', A: 'version of the system image', b: 'number of this boot', B: 'build of the system', C: 'folder for caches (`/var/cache`)', d: 'folder with credentials', D: 'folder for shared data', E: 'folder for settings (`/etc`)', f: 'instance name as a path', g: 'group that runs systemd', G: 'number of this group', h: 'home folder of the user that runs systemd', H: 'name of the computer', i: 'instance name: the part after `@`', I: 'instance name, with escapes undone',
  j: 'last part of the name before `@`', J: 'the same, with escapes undone', l: 'short name of the computer', L: 'folder for logs (`/var/log`)', m: 'machine ID', M: 'name of the system image', n: 'full name of the unit', N: 'name of the unit without its ending', o: 'ID of the system, for example `debian`', p: 'name before `@`', P: 'the same, with escapes undone', q: 'free name of the computer', s: 'shell of the user that runs systemd', S: 'folder for saved data (`/var/lib`)', t: 'folder for runtime files (`/run`)', T: 'folder for temporary files (`/tmp`)',
  u: 'user that runs systemd (`root` for the system)', U: 'number of this user', v: 'version of the kernel', V: 'folder for larger temporary files (`/var/tmp`)', w: 'version of the system', W: 'variant of the system', y: 'path of the unit file', Y: 'folder of the unit file', '%': 'a percent sign',
};

/** Targets and other units that come with systemd. */
export const KNOWN_UNITS: Record<string, string> = {
  'multi-user.target': 'the normal start of a computer without a desktop', 'graphical.target': 'the start with a desktop', 'default.target': 'the state that the computer starts into', 'basic.target': 'the basic system', 'sysinit.target': 'the first part of the start', 'network.target': 'the network programs run, but there may be no connection yet', 'network-online.target': 'the network is connected', 'network-pre.target': 'before the network is set up', 'timers.target': 'all timers', 'sockets.target': 'all sockets', 'paths.target': 'all path units', 'local-fs.target': 'the local disks are mounted', 'remote-fs.target': 'the network disks are mounted', 'nss-lookup.target': 'names can be looked up', 'time-sync.target': 'the clock is right', 'rescue.target': 'rescue mode', 'emergency.target': 'emergency mode', 'shutdown.target': 'the shutdown', 'reboot.target': 'the restart', 'poweroff.target': 'turning off', 'getty.target': 'the text logins', 'swap.target': 'the swap', 'umount.target': 'unmounting', 'sleep.target': 'sleep', 'suspend.target': 'sleep', 'graphical-session.target': 'the desktop of the user',
};
export const UNIT_TYPES: Record<string, string> = { service: 'service', socket: 'socket', timer: 'timer', target: 'target: a group of units', path: 'watcher for files', mount: 'mounted disk or folder', automount: 'mount at the first use', swap: 'swap space', slice: 'group with shared limits', scope: 'programs started from outside', device: 'device' };
