/** Meaning of the fields in Kubernetes manifests, kustomizations and Helm templates. Field names come from the Kubernetes API. */
import { code } from './builder';

/** `@Type` starts a type; then one field per line: `name>TypeOfValue|meaning`. */
const FIELDS = `
@Meta
name|Name of the object. It must be unique for this kind in the namespace.
generateName|Start of the name; the cluster adds random characters.
namespace|Namespace of the object.
labels>Labels|Labels: used to find and group objects.
annotations|Notes for tools. They are not used to find objects.
finalizers|Tasks that must finish before the object is really deleted.
ownerReferences|Objects that this one belongs to.
@Selector
matchLabels>Labels|Finds objects that have all these labels.
matchExpressions>Expression|Rules for labels.
@Expression
key|Name of the label.
operator|\`In\`, \`NotIn\`, \`Exists\` or \`DoesNotExist\`.
values|Values to compare with.
@PodTemplate
metadata>Meta|Name and labels for each pod.
spec>PodSpec|Content of each pod.
@PodSpec
containers>Container|The containers of the pod. They share the network.
initContainers>Container|Containers that must finish before the others start.
volumes>Volume|Storage that containers can mount.
restartPolicy|When to restart containers: \`Always\` (default), \`OnFailure\` or \`Never\`.
serviceAccountName|Identity of the pod for the API and its permissions.
automountServiceAccountToken|Whether the pod gets a token for the API.
nodeSelector|Labels that the node must have.
nodeName|Puts the pod on this node.
affinity>Affinity|Rules for where the pod may run.
tolerations>Toleration|Lets the pod run on nodes with these taints.
topologySpreadConstraints>Spread|Spreads the pods over nodes or zones.
imagePullSecrets>SecretName|Secrets with the login for the image registry.
securityContext>PodSecurity|Security settings for all containers.
terminationGracePeriodSeconds|Seconds the pod gets to shut down before it is killed. The default is 30.
activeDeadlineSeconds|Longest time in seconds that the pod may run.
hostNetwork|Uses the network of the node directly.
hostPID|Lets the pod see all processes of the node.
hostIPC|Shares memory communication with the node.
hostname|Host name inside the pod.
subdomain|Subdomain of the host name.
dnsPolicy|How the pod resolves names.
dnsConfig|DNS settings.
hostAliases|Extra lines for /etc/hosts.
priorityClassName|How important the pod is.
schedulerName|Program that chooses the node.
shareProcessNamespace|Lets the containers see each other's processes.
runtimeClassName|Container runtime for the pod.
enableServiceLinks|Whether the pod gets environment variables for each Service.
@SecretName
name|Name of the Secret.
@Container
name|Name of the container. It must be unique in the pod.
image|Image to run.
imagePullPolicy|When to download the image: \`Always\`, \`IfNotPresent\` or \`Never\`.
command|Replaces the ENTRYPOINT of the image.
args|Replaces the CMD of the image.
workingDir|Working directory.
ports>ContainerPort|Ports that the container listens on. This is information; it does not open or close anything.
env>EnvVar|Environment variables.
envFrom>EnvFrom|Takes all values of a ConfigMap or Secret as environment variables.
resources>Resources|Requested and maximum CPU and memory.
volumeMounts>Mount|Where volumes appear in the container.
livenessProbe>Probe|Restarts the container when this check fails.
readinessProbe>Probe|Sends no traffic to the pod while this check fails.
startupProbe>Probe|Holds back the other checks until the program has started.
lifecycle>Lifecycle|Actions after the start and before the stop.
securityContext>Security|Security settings of this container.
stdin|Keeps the input open.
tty|Uses a terminal.
restartPolicy|\`Always\` makes an init container keep running beside the others (sidecar).
terminationMessagePath|File with the last message of the container.
terminationMessagePolicy|Where the last message comes from.
@ContainerPort
containerPort|Port in the container.
name|Name of the port, which Services can use.
protocol|\`TCP\` (default), \`UDP\` or \`SCTP\`.
hostPort|Also opens this port on the node.
hostIP|Address of the node for the host port.
@EnvVar
name|Name of the variable.
value|Value. It must be text, so put numbers and true/false in quotes.
valueFrom>EnvSource|Takes the value from somewhere else.
@EnvSource
configMapKeyRef>KeyRef|One value of a ConfigMap.
secretKeyRef>KeyRef|One value of a Secret.
fieldRef>FieldRef|A field of the pod itself.
resourceFieldRef|A CPU or memory setting of the container.
@KeyRef
name|Name of the ConfigMap or Secret.
key|Key in it.
optional|Starts the pod even if it is missing.
@FieldRef
fieldPath|Path of the field, e.g. \`metadata.name\` or \`status.podIP\`.
apiVersion|API version of the field.
@EnvFrom
configMapRef>Ref|All values of this ConfigMap.
secretRef>Ref|All values of this Secret.
prefix|Text to put before each name.
@Ref
name|Name of the object.
optional|Starts the pod even if it is missing.
@Resources
requests>Quantities|What the container gets for sure. The node is chosen with it.
limits>Quantities|Most that the container may use. Above the memory limit it is killed; above the CPU limit it is slowed down.
claims|Special devices.
@Quantities
cpu|CPU: \`1\` is one core, \`500m\` is half a core.
memory|Memory, e.g. \`256Mi\` or \`1Gi\`.
storage|Size of the storage, e.g. \`10Gi\`.
ephemeral-storage|Temporary disk space on the node.
@Mount
name|Name of the volume.
mountPath|Directory in the container.
subPath|Only this file or directory of the volume. Later changes of a ConfigMap do not arrive.
subPathExpr|Like subPath, with variables.
readOnly|Does not allow writing.
mountPropagation|Whether mounts are passed on.
@Volume
name|Name of the volume in the pod.
configMap>ConfigMapVolume|Files made from a ConfigMap.
secret>SecretVolume|Files made from a Secret.
emptyDir>EmptyDir|Empty directory that is deleted together with the pod.
persistentVolumeClaim>ClaimRef|Storage that stays when the pod is deleted.
hostPath>HostPath|Directory of the node. This can give access to the node, so avoid it.
projected|Several sources in one directory.
downwardAPI|Files with information about the pod.
nfs|Directory of an NFS server.
csi|Storage of an external driver.
ephemeral|Storage that is made for this pod.
@ConfigMapVolume
name|Name of the ConfigMap.
items>KeyPath|Only these keys.
defaultMode|Permissions of the files.
optional|Starts the pod even if it is missing.
@SecretVolume
secretName|Name of the Secret.
items>KeyPath|Only these keys.
defaultMode|Permissions of the files.
optional|Starts the pod even if it is missing.
@KeyPath
key|Key to use.
path|Name of the file.
mode|Permissions of the file.
@EmptyDir
medium|\`Memory\` keeps the files in memory.
sizeLimit|Largest size.
@ClaimRef
claimName|Name of the PersistentVolumeClaim.
readOnly|Does not allow writing.
@HostPath
path|Path on the node.
type|What must exist there, e.g. \`Directory\`.
@Probe
httpGet>HttpGet|Sends an HTTP request. Status 200 to 399 is good.
tcpSocket>TcpSocket|Checks whether the port accepts connections.
exec>Exec|Runs a command. Exit code 0 is good.
grpc|Uses the gRPC health check.
initialDelaySeconds|Seconds to wait before the first check.
periodSeconds|Seconds between checks. The default is 10.
timeoutSeconds|Longest time for one check. The default is 1.
failureThreshold|Failures in a row that count as failed. The default is 3.
successThreshold|Good checks in a row that count as good.
terminationGracePeriodSeconds|Seconds to shut down after a failed check.
@HttpGet
path|Path of the request.
port|Port number or name.
scheme|\`HTTP\` or \`HTTPS\`.
host|Host to connect to. The default is the pod.
httpHeaders|Headers of the request.
@TcpSocket
port|Port number or name.
host|Host to connect to.
@Exec
command|Command to run. It does not start a shell.
@Lifecycle
postStart>Handler|Runs right after the start.
preStop>Handler|Runs before the container is stopped.
@Handler
exec>Exec|Runs a command.
httpGet>HttpGet|Sends an HTTP request.
sleep|Waits for some seconds.
@Security
runAsUser|User ID of the process.
runAsGroup|Group ID of the process.
runAsNonRoot|Refuses to start as root.
readOnlyRootFilesystem|Does not allow writing to the files of the image.
allowPrivilegeEscalation|Whether a process may get more rights than its parent.
privileged|Nearly full access to the node.
capabilities>Capabilities|Single Linux rights.
seccompProfile>Seccomp|Filter for system calls.
seLinuxOptions|SELinux labels.
appArmorProfile|AppArmor profile.
@PodSecurity
runAsUser|User ID of the processes.
runAsGroup|Group ID of the processes.
runAsNonRoot|Refuses to start as root.
fsGroup|Group that owns the files of volumes.
fsGroupChangePolicy|When the owner of volume files is changed.
supplementalGroups|More groups for the processes.
seccompProfile>Seccomp|Filter for system calls.
seLinuxOptions|SELinux labels.
sysctls|Kernel settings.
@Capabilities
add|Rights to add.
drop|Rights to take away. \`ALL\` takes away all.
@Seccomp
type|\`RuntimeDefault\`, \`Localhost\` or \`Unconfined\`.
localhostProfile|File with the profile on the node.
@Toleration
key|Key of the taint.
operator|\`Equal\` (default) or \`Exists\`.
value|Value of the taint.
effect|\`NoSchedule\`, \`PreferNoSchedule\` or \`NoExecute\`.
tolerationSeconds|How long the pod may stay on the node.
@Affinity
nodeAffinity|Rules for the labels of nodes.
podAffinity|Runs near certain pods.
podAntiAffinity|Runs away from certain pods.
@Spread
maxSkew|Largest difference in the number of pods.
topologyKey|Label of the node that forms the groups, e.g. the zone.
whenUnsatisfiable|\`DoNotSchedule\` or \`ScheduleAnyway\`.
labelSelector>Selector|Pods to count.
@Pod
spec>PodSpec|What the pod runs.
@Deployment
spec>DeploymentSpec|The wanted state.
@DeploymentSpec
replicas|Number of pods.
selector>Selector|Which pods belong to it. It must match the labels of the template and cannot be changed later.
template>PodTemplate|Pattern for the pods. A change here starts an update.
strategy>Strategy|How old pods are replaced.
minReadySeconds|Seconds a new pod must be ready before it counts.
revisionHistoryLimit|Number of old versions to keep for a rollback.
progressDeadlineSeconds|Seconds until an update counts as stuck.
paused|Holds back updates.
@Strategy
type|\`RollingUpdate\` (step by step) or \`Recreate\` (stop all first, with an interruption).
rollingUpdate>Rolling|Settings for the step by step update.
@Rolling
maxSurge|How many extra pods may run during the update.
maxUnavailable|How many pods may be missing during the update.
partition|Only pods with this number or higher are updated.
@ReplicaSet
spec>ReplicaSetSpec|The wanted state.
@ReplicaSetSpec
replicas|Number of pods.
selector>Selector|Which pods belong to it.
template>PodTemplate|Pattern for the pods.
minReadySeconds|Seconds a new pod must be ready before it counts.
@StatefulSet
spec>StatefulSetSpec|The wanted state.
@StatefulSetSpec
replicas|Number of pods. Their names end in 0, 1, 2 and so on.
serviceName|Headless Service that gives each pod its own DNS name.
selector>Selector|Which pods belong to it.
template>PodTemplate|Pattern for the pods.
volumeClaimTemplates>Claim|Own storage for each pod.
podManagementPolicy|\`OrderedReady\` (one after the other) or \`Parallel\`.
updateStrategy>Strategy|How pods are updated.
revisionHistoryLimit|Number of old versions to keep.
minReadySeconds|Seconds a new pod must be ready before it counts.
persistentVolumeClaimRetentionPolicy|What happens to the storage when pods are deleted.
@DaemonSet
spec>DaemonSetSpec|The wanted state.
@DaemonSetSpec
selector>Selector|Which pods belong to it.
template>PodTemplate|Pattern for the pod on each node.
updateStrategy>Strategy|How pods are updated.
minReadySeconds|Seconds a new pod must be ready before it counts.
revisionHistoryLimit|Number of old versions to keep.
@Job
metadata>Meta|Name and labels.
spec>JobSpec|The work to do.
@JobSpec
template>PodTemplate|Pattern for the pods. The restart policy must be \`OnFailure\` or \`Never\`.
backoffLimit|How often to try again. The default is 6.
completions|Number of pods that must succeed.
parallelism|Number of pods at the same time.
activeDeadlineSeconds|Longest time for the whole Job.
ttlSecondsAfterFinished|Deletes the Job this many seconds after its end.
completionMode|\`Indexed\` gives each pod a number.
suspend|Holds back the Job.
selector>Selector|Usually left out; the cluster sets it.
podFailurePolicy|Rules for certain failures.
@CronJob
spec>CronJobSpec|Schedule and work.
@CronJobSpec
schedule|Time in cron format: minute, hour, day, month, weekday.
timeZone|Time zone of the schedule, e.g. \`Europe/Berlin\`.
jobTemplate>Job|Pattern for each Job.
concurrencyPolicy|When the last Job still runs: \`Allow\` (default), \`Forbid\` or \`Replace\`.
successfulJobsHistoryLimit|Number of successful Jobs to keep.
failedJobsHistoryLimit|Number of failed Jobs to keep.
startingDeadlineSeconds|How late a Job may start.
suspend|Starts no new Jobs.
@Service
spec>ServiceSpec|Address and target pods.
@ServiceSpec
type|\`ClusterIP\` (inside only, default), \`NodePort\`, \`LoadBalancer\` or \`ExternalName\`.
selector>Labels|Labels of the pods that get the traffic.
ports>ServicePort|Ports of the Service.
clusterIP|Fixed address. \`None\` makes a headless Service: DNS returns the pods directly.
externalName|DNS name to point to.
externalTrafficPolicy|\`Local\` keeps the address of the client.
internalTrafficPolicy|\`Local\` uses only pods on the same node.
sessionAffinity|\`ClientIP\` sends a client always to the same pod.
loadBalancerClass|Which load balancer to use.
loadBalancerSourceRanges|Addresses that may use the load balancer.
loadBalancerIP|Address of the load balancer. Deprecated.
externalIPs|Extra addresses for the Service.
ipFamilyPolicy|Whether IPv4 and IPv6 are used.
ipFamilies|\`IPv4\`, \`IPv6\` or both.
publishNotReadyAddresses|Also uses pods that are not ready.
@ServicePort
port|Port of the Service.
targetPort|Port of the container, as a number or name. The default is the same as \`port\`.
nodePort|Port on every node, usually 30000 to 32767.
name|Name of the port. Needed when there are several.
protocol|\`TCP\` (default), \`UDP\` or \`SCTP\`.
appProtocol|Protocol of the application, e.g. \`http\`.
@Ingress
spec>IngressSpec|Rules for traffic from outside.
@IngressSpec
ingressClassName|Which Ingress controller handles it.
rules>IngressRule|Rules for hosts and paths.
tls>IngressTls|Certificates for HTTPS.
defaultBackend>Backend|Service for all other requests.
@IngressRule
host|Host name that the rule is for.
http>IngressHttp|Rules for paths.
@IngressHttp
paths>IngressPath|Paths and their Services.
@IngressPath
path|Path in the address.
pathType|\`Prefix\` (this path and below), \`Exact\` or \`ImplementationSpecific\`.
backend>Backend|Where the requests go.
@Backend
service>BackendService|Service that gets the requests.
resource|Other object that gets the requests.
@BackendService
name|Name of the Service.
port>BackendPort|Port of the Service.
@BackendPort
number|Port number.
name|Port name.
@IngressTls
hosts|Host names of the certificate.
secretName|Secret with the certificate.
@NetworkPolicy
spec>NetworkPolicySpec|Which connections are allowed.
@NetworkPolicySpec
podSelector>Selector|Pods that the policy is for. \`{}\` means all in the namespace.
policyTypes|\`Ingress\`, \`Egress\` or both. Listed directions are closed except for the rules below.
ingress>PolicyRule|Allowed incoming connections.
egress>PolicyRule|Allowed outgoing connections.
@PolicyRule
from>Peer|Where connections may come from.
to>Peer|Where connections may go.
ports|Allowed ports.
@Peer
podSelector>Selector|Pods with these labels.
namespaceSelector>Selector|Namespaces with these labels.
ipBlock>IpBlock|Address range.
@IpBlock
cidr|Address range, e.g. \`10.0.0.0/8\`.
except|Parts that are not allowed.
@HorizontalPodAutoscaler
spec>AutoscalerSpec|Limits and targets.
@AutoscalerSpec
scaleTargetRef>TargetRef|What is scaled.
minReplicas|Lowest number of pods.
maxReplicas|Highest number of pods.
metrics>Metric|What the number of pods depends on.
targetCPUUtilizationPercentage|Target CPU use (autoscaling/v1).
behavior|How fast it may grow and shrink.
@TargetRef
apiVersion|API version of the target.
kind|Kind of the target.
name|Name of the target.
@Metric
type|Kind of value, e.g. \`Resource\`.
resource>MetricResource|CPU or memory.
pods|Own value of the pods.
object|Value of another object.
external|Value from outside the cluster.
@MetricResource
name|\`cpu\` or \`memory\`.
target>MetricTarget|Target value.
@MetricTarget
type|\`Utilization\`, \`AverageValue\` or \`Value\`.
averageUtilization|Percent of the requested resources.
averageValue|Average for each pod.
@Claim
metadata>Meta|Name and labels.
spec>ClaimSpec|The wanted storage.
@ClaimSpec
accessModes|\`ReadWriteOnce\` (one node), \`ReadOnlyMany\`, \`ReadWriteMany\` or \`ReadWriteOncePod\`.
resources>Resources|Size of the storage.
storageClassName|Kind of storage.
volumeName|Use exactly this PersistentVolume.
volumeMode|\`Filesystem\` or \`Block\`.
selector>Selector|Labels of the PersistentVolume.
dataSource|Copy the content from here.
@PersistentVolume
spec>VolumeSpec|The storage.
@VolumeSpec
capacity>Quantities|Size.
accessModes|\`ReadWriteOnce\` (one node), \`ReadOnlyMany\`, \`ReadWriteMany\` or \`ReadWriteOncePod\`.
persistentVolumeReclaimPolicy|After the claim is deleted: \`Retain\` keeps the data, \`Delete\` deletes it.
storageClassName|Kind of storage.
hostPath>HostPath|Directory of one node. Only for tests.
nfs|Directory of an NFS server.
csi|Storage of an external driver.
local|Disk of one node.
nodeAffinity|Nodes that can use it.
mountOptions|Options for mounting.
volumeMode|\`Filesystem\` or \`Block\`.
claimRef|Claim that uses it.
@StorageClass
provisioner|Driver that creates the storage.
parameters|Settings for the driver.
reclaimPolicy|\`Delete\` (default) deletes the data with the claim; \`Retain\` keeps it.
volumeBindingMode|\`WaitForFirstConsumer\` waits until a pod needs it.
allowVolumeExpansion|Whether claims can grow.
mountOptions|Options for mounting.
@Role
rules>RbacRule|What is allowed. Everything else is not.
aggregationRule|Collects the rules of other ClusterRoles.
@RbacRule
apiGroups|API groups. \`""\` is the core group with pods, Services and others.
resources|Resource types. \`*\` means all.
verbs|Allowed actions. \`*\` means all.
resourceNames|Only objects with these names.
nonResourceURLs|Addresses that are not resources.
@RoleBinding
roleRef>RoleRef|Role to give. It cannot be changed later.
subjects>Subject|Who gets the role.
@RoleRef
apiGroup|API group of the role.
kind|\`Role\` or \`ClusterRole\`.
name|Name of the role.
@Subject
kind|\`User\`, \`Group\` or \`ServiceAccount\`.
name|Name of the user, group or account.
namespace|Namespace of the ServiceAccount.
apiGroup|API group.
@ConfigMap
data|Settings as text: keys and values.
binaryData|Values that are not text, in base64.
immutable|Does not allow changes.
@Secret
type|Type of the Secret. \`Opaque\` means any content.
data|Values in base64. This is not encryption: everybody who can read the object can read them.
stringData|Values as normal text. The cluster changes them to base64.
immutable|Does not allow changes.
@ServiceAccount
automountServiceAccountToken|Whether pods get a token for the API.
imagePullSecrets>SecretName|Secrets with the login for the image registry.
secrets|Secrets that belong to the account.
@Namespace
spec|Settings of the namespace.
@PodDisruptionBudget
spec>BudgetSpec|How many pods must stay.
@BudgetSpec
minAvailable|Fewest pods that must be up during maintenance.
maxUnavailable|Most pods that may be down during maintenance.
selector>Selector|Pods to protect.
@ResourceQuota
spec>QuotaSpec|Limits of the namespace.
@QuotaSpec
hard|Highest total for each resource.
scopes|Count only pods of these kinds.
@LimitRange
spec>LimitRangeSpec|Limits for single objects.
@LimitRangeSpec
limits>LimitItem|List of limits.
@LimitItem
type|\`Container\`, \`Pod\` or \`PersistentVolumeClaim\`.
default>Quantities|Limit for containers without one.
defaultRequest>Quantities|Request for containers without one.
max>Quantities|Largest value.
min>Quantities|Smallest value.
@Kustomization
resources|Files, directories or URLs to include.
namespace|Sets this namespace for all objects.
namePrefix|Text before every name.
nameSuffix|Text after every name.
labels|Labels to add.
commonLabels|Labels for all objects and selectors. Deprecated: use \`labels\`.
commonAnnotations|Annotations for all objects.
images>KustomizeImage|Changes images.
patches>KustomizePatch|Changes to single objects.
replicas|Changes the number of pods.
configMapGenerator>Generator|Makes ConfigMaps. A hash in the name restarts the pods after a change.
secretGenerator>Generator|Makes Secrets.
generatorOptions|Settings for the generators.
components|Reusable parts to include.
helmCharts|Helm charts to include.
replacements|Copies values from one object to another.
@KustomizeImage
name|Image to change.
newName|New name of the image.
newTag|New tag.
digest|New digest.
@KustomizePatch
path|File with the change.
patch|The change itself.
target|Objects to change.
@Generator
name|Name of the object.
files|Files to include.
literals|Values as key=value.
envs|Files with lines of NAME=value.
`;

const TYPES = new Map<string, Map<string, { text: string; type?: string }>>();
{
  let now = new Map<string, { text: string; type?: string }>();
  for (const l of FIELDS.trim().split('\n')) {
    if (l[0] === '@') { now = new Map(); TYPES.set(l.slice(1), now); continue; }
    const i = l.indexOf('|');
    const [name, type] = l.slice(0, i).split('>');
    now.set(name, { text: l.slice(i + 1), type });
  }
}

/** Current API version and meaning of each kind. */
export const KINDS: Record<string, { api: string[]; type: string; text: string }> = {};
for (const l of `
Pod|v1||one or more containers that run together
Deployment|apps/v1||keeps copies of a pod running and updates them step by step
ReplicaSet|apps/v1||keeps a number of pods running; usually made by a Deployment
StatefulSet|apps/v1||pods with a fixed name and their own storage
DaemonSet|apps/v1||one pod on every node
Job|batch/v1||runs pods until the work is done
CronJob|batch/v1||starts a Job on a schedule
Service|v1||a stable address for a group of pods
Ingress|networking.k8s.io/v1||brings HTTP traffic from outside to Services
NetworkPolicy|networking.k8s.io/v1||says which connections pods may use
HorizontalPodAutoscaler|autoscaling/v2,autoscaling/v1||changes the number of pods with the load
PersistentVolumeClaim|v1|Claim|a request for storage
PersistentVolume|v1||storage of the cluster
StorageClass|storage.k8s.io/v1||a kind of storage
Role|rbac.authorization.k8s.io/v1||permissions in one namespace
ClusterRole|rbac.authorization.k8s.io/v1|Role|permissions in the whole cluster
RoleBinding|rbac.authorization.k8s.io/v1||gives a role to users or ServiceAccounts in one namespace
ClusterRoleBinding|rbac.authorization.k8s.io/v1|RoleBinding|gives a ClusterRole to users or ServiceAccounts everywhere
ConfigMap|v1||settings that are not secret
Secret|v1||passwords, keys and tokens
ServiceAccount|v1||an identity for pods
Namespace|v1||a separate area of the cluster
PodDisruptionBudget|policy/v1||how many pods must stay up during maintenance
ResourceQuota|v1||limits for a whole namespace
LimitRange|v1||default and maximum resources for containers
Kustomization|kustomize.config.k8s.io/v1beta1||a list of files and changes for kustomize
`.trim().split('\n')) { const [k, api, type, text] = l.split('|'); KINDS[k] = { api: api.split(','), type: type || k, text }; }

const VALUES: Record<string, string> = {
  'type ClusterIP': 'Reachable only inside the cluster.', 'type NodePort': 'Also opens a port on every node.', 'type LoadBalancer': 'Also asks the cloud for a load balancer with an outside address.', 'type ExternalName': 'Points to a DNS name.',
  'type RollingUpdate': 'Replaces the pods step by step.', 'type Recreate': 'Stops all old pods first. The service is interrupted.', 'type Opaque': 'Any content.', 'type kubernetes.io/tls': 'A certificate and its key.', 'type kubernetes.io/dockerconfigjson': 'Login for an image registry.',
  'imagePullPolicy Always': 'Checks the registry at every start.', 'imagePullPolicy IfNotPresent': 'Downloads the image only if the node does not have it.', 'imagePullPolicy Never': 'Never downloads the image.',
  'restartPolicy Always': 'Always starts it again.', 'restartPolicy OnFailure': 'Starts it again only after an error.', 'restartPolicy Never': 'Does not start it again.',
  'pathType Prefix': 'This path and everything below it.', 'pathType Exact': 'Only exactly this path.', 'concurrencyPolicy Forbid': 'Skips the new Job while the old one runs.', 'concurrencyPolicy Replace': 'Stops the old Job.', 'concurrencyPolicy Allow': 'Lets both run.',
  'clusterIP None': 'Headless: no own address; DNS returns the pods directly.',
};

const TOP: Record<string, string> = { apiVersion: 'API group and version of the kind.', kind: 'Type of the object.', metadata: 'Name, namespace and labels.', status: 'State that the cluster writes. Do not set it yourself.' };

export interface Manifest { kind: string; type: string }
/** Reads the kind of one YAML document, or nothing if it is not a Kubernetes object. */
export function manifestOf(doc: string): Manifest | undefined {
  if (!/^apiVersion:/m.test(doc)) return undefined;
  const kind = /^kind:[ \t]*["']?([A-Za-z]+)/m.exec(doc)?.[1];
  return kind ? { kind, type: Object.hasOwn(KINDS, kind) ? KINDS[kind].type : '' } : undefined;
}
export const looksLikeManifest = (src: string) => /^apiVersion:[ \t]*\S/m.test(src) && /^kind:[ \t]*[A-Z]/m.test(src);
export const looksLikeHelm = (src: string) => /\{\{-?\s*(\.(Values|Release|Chart|Files|Capabilities)\b|(if|range|with|define|include|template|toYaml|end)\b)/.test(src);

/** Meaning of a field, given the keys from the top of the document. */
export function manifestKey(m: Manifest, path: string[]): { text?: string; warn?: string } {
  if (path.length === 1 && Object.hasOwn(TOP, path[0]) && !(path[0] === 'metadata' && !m.type)) return { text: TOP[path[0]] };
  let type: string | undefined = path[0] === 'metadata' ? 'Meta' : m.type;
  for (let k = path[0] === 'metadata' ? 1 : 0; k < path.length; k++) {
    if (type === 'Labels') return { text: 'Label.' };
    const fields: Map<string, { text: string; type?: string }> | undefined = type ? TYPES.get(type) : undefined;
    if (!fields) return {};
    const f = fields.get(path[k]);
    if (!f) {
      const near = k === path.length - 1 ? [...fields.keys()].find(x => x.toLowerCase() === path[k].toLowerCase()) : undefined;
      return near ? { warn: `Field names are case-sensitive: write ${code(near)}.` } : {};
    }
    if (k === path.length - 1) return { text: f.text };
    type = f.type;
  }
  return {};
}

const UNITS: Record<string, string> = { Ki: 'KiB', Mi: 'MiB', Gi: 'GiB', Ti: 'TiB', k: 'kB', M: 'MB', G: 'GB', T: 'TB' };

/** Meaning of a plain value and problems with it. */
export function manifestValue(m: Manifest, path: string[], raw: string): { text?: string; warn?: string; error?: string } {
  const key = path[path.length - 1], up = path[path.length - 2], quoted = /^["']/.test(raw), v = raw.replace(/^(["'])([\s\S]*)\1$/, '$2');
  if (path.length === 1 && key === 'kind') return Object.hasOwn(KINDS, v) ? { text: `${v}: ${KINDS[v].text}.` } : { text: 'Kind that is not built in. It comes from an extension, or is not described here.' };
  if (path.length === 1 && key === 'apiVersion') {
    const now = Object.hasOwn(KINDS, m.kind) ? KINDS[m.kind].api : undefined;
    return now && !now.includes(v) ? { warn: `${code(m.kind)} is now in ${code(now[0])}. Clusters may refuse ${code(v)}.` } : {};
  }
  if (/^(cpu|memory|storage|ephemeral-storage)$/.test(key) && /^(requests|limits|capacity|default|defaultRequest|max|min)$/.test(up ?? '')) {
    const q = /^(\d+(?:\.\d+)?)(m|[KMGT]i|[kMGT])?$/.exec(v);
    if (!q) return {};
    if (key === 'cpu') return q[2] === 'm' ? { text: `${Number(q[1]) / 1000} of a CPU core.`.replace(/^(\d+) of a CPU core/, (_, n) => `${n} CPU ${n === '1' ? 'core' : 'cores'}`) } : q[2] ? {} : { text: `${q[1]} CPU ${q[1] === '1' ? 'core' : 'cores'}.` };
    if (q[2] === 'm') return { warn: `${code(v)} means thousandths of a byte. Write ${code(`${q[1]}Mi`)} for mebibytes.` };
    return q[2] ? { text: `${q[1]} ${UNITS[q[2]]}.` } : { text: `${q[1]} bytes.`, warn: Number(q[1]) < 1e6 ? `${code(v)} is a number of bytes. Add a unit such as ${code('Mi')}.` : undefined };
  }
  const notText = !quoted && /^(true|false|null|~|[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?)$/i.test(v);
  if (notText && ((key === 'value' && up === 'env') || ((up === 'labels' || up === 'annotations' || up === 'matchLabels' || up === 'nodeSelector') && path.length > 1) || (path.length === 2 && ((up === 'data' && m.kind === 'ConfigMap') || (up === 'stringData' && m.kind === 'Secret'))))) return { error: `This value must be text. Put it in quotes: ${code(`"${v}"`)}.` };
  if (m.kind === 'Secret' && path.length === 2 && up === 'data' && !/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v)) return { error: 'This is not base64. Encode the value, or write it under `stringData`.' };
  if (key === 'image' && /^(initC|c)ontainers$/.test(up ?? '') && !v.includes('@') && (!/:[^/]+$/.test(v) || v.endsWith(':latest'))) return { warn: 'Without a fixed tag, the image can change by itself and a rollback does not help. Write a version, e.g. `name:1.2.3`.' };
  if (key === 'privileged' && v === 'true') return { warn: 'A privileged container has nearly full access to the node.' };
  if (key === 'schedule' && m.kind === 'CronJob' && v.trim().split(/\s+/).length !== 5 && !v.startsWith('@')) return { error: 'A schedule needs five fields: minute, hour, day, month and weekday.' };
  return Object.hasOwn(VALUES, `${key} ${v}`) ? { text: VALUES[`${key} ${v}`] } : {};
}

/** What one `{{ ... }}` of a Helm template does. */
export function templateText(t: string): string {
  const s = t.replace(/^\{\{-?\s*/, '').replace(/\s*-?\}\}$/, '');
  if (s.startsWith('/*')) return 'Comment of the template.';
  const w = /^[a-zA-Z]+/.exec(s)?.[0];
  switch (w) {
    case 'if': return 'Uses the lines up to `end` only if this is set or true.';
    case 'else': return /^else\s+if/.test(s) ? 'Otherwise, if this is set or true.' : 'Otherwise.';
    case 'end': return 'Ends the block.';
    case 'range': return 'Repeats the lines up to `end` for each item.';
    case 'with': return 'Uses the lines up to `end` with this as the current value `.`, if it is set.';
    case 'define': return 'Defines a named part for `include`.';
    case 'include': case 'template': return 'Inserts a named part.';
  }
  const v = /\.(Values|Release|Chart|Files|Capabilities)\b(?:\.([\w.]+))?/.exec(s);
  if (v) return { Values: `Inserts the value ${code(v[2] ?? '')} from values.yaml, \`-f\` or \`--set\``, Release: `Inserts information about the release: ${code(v[2] ?? '')}`, Chart: `Inserts ${code(v[2] ?? '')} from Chart.yaml`, Files: 'Uses a file of the chart', Capabilities: 'Uses information about the cluster' }[v[1]] + `${/\|\s*default\b/.test(s) ? ', with a default' : ''}.`;
  return 'Inserts the result of this template expression.';
}
