/** Names and grammar of Redis 8.12, taken from its source code and command lists, with own descriptions. */
const pairs = (t: string) => new Map(t.split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));
export interface RedisCommand { name: string; /** w writes, r reads, a for administrators, d dangerous, b can wait */ flags: string; /** Type of the key. */ type: string; since: string; /** What replaced it. */ old: string; syntax: string; text: string }
/** Name, flags, type of the key, first version, replacement, grammar, description. In the grammar, `!` marks a key, `#` a whole number, `%` a number, `?` a pattern and `@` a Unix time. */
export const COMMANDS = new Map(`ACL|||6.0.0|||Manages users and their rights.
ACL CAT|||6.0.0||[<category>]|Lists the groups of commands, or the commands of a group.
ACL DELUSER|ad||6.0.0||(<username>)+|Deletes users and closes their connections.
ACL DRYRUN|ad||7.0.0||<username> <command> [(<arg>)+]|Tests if a user may run a command, without running it.
ACL GENPASS|||6.0.0||[<#bits>]|Makes a random password.
ACL GETUSER|ad||6.0.0||<username>|Shows the rights of a user.
ACL HELP|||6.0.0|||Shows help about these commands.
ACL LIST|ad||6.0.0|||Lists all users with their rights.
ACL LOAD|ad||6.0.0|||Reads the users from the ACL file again.
ACL LOG|ad||6.0.0||[{RESET¦<#popcount>}]|Shows refused commands and logins.
ACL SAVE|ad||6.0.0|||Saves the users to the ACL file.
ACL SETUSER|ad||6.0.0||<username> [(<rule>)+]|Creates a user or changes the rights.
ACL USERS|ad||6.0.0|||Lists the names of all users.
ACL WHOAMI|||6.0.0|||Shows the user of this connection.
APPEND|w|string|2.0.0||<!key> <value>|Adds text at the end of a value.
ARCOUNT|r|array|8.8.0||<!key>|Counts the filled places of an array.
ARDEL|w|array|8.8.0||<!key> (<#index>)+|Empties places of an array.
ARDELRANGE|w|array|8.8.0||<!key> (<#start> <#end>)+|Empties ranges of an array.
ARGET|r|array|8.8.0||<!key> <#index>|Reads the value at one place of an array.
ARGETRANGE|r|array|8.8.0||<!key> <#start> <#end>|Reads a range of an array.
ARGREP|r|array|8.8.0||<!key> <start> <end> ({EXACT <string>¦MATCH <string>¦GLOB <pattern>¦RE <pattern>})+ [({AND¦OR¦LIMIT <#limit>¦WITHVALUES¦NOCASE})+]|Finds values of an array by their text.
ARINFO|r|array|8.8.0||<!key> [FULL]|Shows details about an array.
ARINSERT|w|array|8.8.0||<!key> (<value>)+|Adds values at the next places of an array.
ARLASTITEMS|r|array|8.8.0||<!key> <#popcount> [REV]|Reads the values that were added last to an array.
ARLEN|r|array|8.8.0||<!key>|Shows the length of an array: the highest index plus 1.
ARMGET|r|array|8.8.0||<!key> (<#index>)+|Reads the values at several places of an array.
ARMSET|w|array|8.8.0||<!key> (<#index> <value>)+|Writes values at several places of an array.
ARNEXT|r|array|8.8.0||<!key>|Shows the index that \`ARINSERT\` would use next.
AROP|r|array|8.8.0||<!key> <#start> <#end> {SUM¦MIN¦MAX¦AND¦OR¦XOR¦MATCH <value>¦USED}|Calculates over a range of an array.
ARRING|w|array|8.8.0||<!key> <#size> (<value>)+|Adds values to an array of fixed size. New values replace the oldest.
ARSCAN|r|array|8.8.0||<!key> <#start> <#end> [LIMIT <#limit>]|Reads the filled places in a range of an array, with their index.
ARSEEK|w|array|8.8.0||<!key> <#index>|Sets the index at which \`ARINSERT\` and \`ARRING\` continue.
ARSET|w|array|8.8.0||<!key> <#index> (<value>)+|Writes one or more values, starting at an index of an array.
ASKING|||3.0.0|||Lets the next command use a hash slot that is moving to this node.
AUTH|||1.0.0||[<username>] <password>|Logs in with a password.
BACKUP|||8.10.0|||Makes a copy of the database for a backup while the server runs.
BACKUP ABORT|ad||8.10.0|||Stops a backup that is not finished.
BACKUP CLEANUP|ad||8.10.0|||Deletes the files of a finished backup.
BACKUP HELP|||8.10.0|||Shows help about these commands.
BACKUP LIST|ad||8.10.0|||Lists the files of the backup.
BACKUP SEAL|ad||8.10.0|||Finishes the backup, so that its files no longer change.
BACKUP START|ad||8.10.0|||Starts a backup into the folder of \`backupdirname\`.
BACKUP STATUS|ad||8.10.0|||Shows the state of the backup.
BF.ADD|w|bloom|1.0.0||<!key> <item>|Adds an item to a Bloom filter. Creates the filter if it is missing.
BF.CARD|r|bloom|2.4.4||<!key>|Estimates how many items a Bloom filter holds.
BF.DEBUG|r|bloom|1.0.0||<!key>|Shows internal details about a Bloom filter.
BF.EXISTS|r|bloom|1.0.0||<!key> <item>|Asks a Bloom filter if it holds an item. \`0\` means certainly not, \`1\` means probably.
BF.INFO|r|bloom|1.0.0||<!key> [{CAPACITY¦SIZE¦FILTERS¦ITEMS¦EXPANSION}]|Shows details about a Bloom filter.
BF.INSERT|w|bloom|1.0.0||<!key> [CAPACITY <#capacity>] [ERROR <%error>] [EXPANSION <#expansion>] [NOCREATE] [NONSCALING] ITEMS (<item>)+|Adds items to a Bloom filter, and sets how it is created if it is missing.
BF.LOADCHUNK|w|bloom|1.0.0||<!key> <#iterator> <data>|Restores a part of a Bloom filter that \`BF.SCANDUMP\` saved.
BF.MADD|w|bloom|1.0.0||<!key> (<item>)+|Adds several items to a Bloom filter.
BF.MEXISTS|r|bloom|1.0.0||<!key> (<item>)+|Asks a Bloom filter about several items.
BF.RESERVE|w|bloom|1.0.0||<!key> <%error_rate> <#capacity> [EXPANSION <#expansion>] [NONSCALING]|Creates a Bloom filter for a number of items and a rate of errors.
BF.SCANDUMP|r|bloom|1.0.0||<!key> <#iterator>|Saves a Bloom filter in parts.
BGREWRITEAOF|ad||1.0.0|||Writes the append-only file again in the background, so that it gets smaller.
BGSAVE|ad||1.0.0||[SCHEDULE]|Saves all databases to disk in the background.
BITCOUNT|r|string|2.6.0||<!key> [<#start-range> <#end-range> [{BYTE¦BIT}]]|Counts the bits that are 1.
BITFIELD|w|string|3.2.0||<!key> [({GET <encoding> <offset-bits>¦OVERFLOW {WRAP¦SAT¦FAIL}¦SET <encoding> <offset-bits> <#value>¦INCRBY <encoding> <offset-bits> <#increment>})+]|Reads and changes small numbers inside of a text value, bit by bit.
BITFIELD_RO|r|string|6.0.0||<!key> [(GET <encoding> <offset-bits>)+]|Reads small numbers inside of a text value.
BITOP|w|string|2.6.0||{AND¦OR¦XOR¦NOT¦DIFF¦DIFF1¦ANDOR¦ONE} <!destkey> (<!key>)+|Combines the bits of several keys, and saves the result.
BITPOS|r|string|2.8.7||<!key> <#bit> [<#start-range> [<#end-range> [{BYTE¦BIT}]]]|Finds the first bit that is 0 or 1.
BITRANGEINTARRAY|r|string|8.12.0||<!key> <#start-range> <#end-range> [{BYTE¦BIT}] [LIMIT <#popcount>] [ZEROS]|Lists the positions of the bits that are 1 in a range.
BLESS|||8.12.0|||Protects keys from being deleted when memory gets low.
BLESS CLEAR|w||8.12.0||<!key> NO-EVICT|Removes the protection from a key.
BLESS GET|||8.12.0||<!key>|Shows the protection of a key.
BLESS SCAN|||8.12.0||<#cursor> NO-EVICT [COUNT <#scancount>]|Lists protected keys step by step.
BLESS SET|w||8.12.0||<!key> NO-EVICT|Protects a key.
BLMOVE|wb|list|6.2.0||<!source> <!destination> {LEFT¦RIGHT} {LEFT¦RIGHT} <%timeout-block>|Moves an element from one list to another. Waits if the list is empty.
BLMOVEM|wb|list|8.10.0||<!source> <!destination> {LEFT¦RIGHT} {LEFT¦RIGHT} <%timeout-block> [{COUNT <#popcount>¦EXACTLY <#exactly>} {OBO¦BULK}]|Moves several elements from one list to another. Waits if there are not enough.
BLMPOP|wb|list|7.0.0||<%timeout-block> <#numkeys> (<!key>)+ {LEFT¦RIGHT} [COUNT <#popcount>]|Takes elements from the first list that is not empty. Waits if all are empty.
BLPOP|wb|list|2.0.0||(<!key>)+ <%timeout-block>|Takes the first element of a list. Waits if all lists are empty.
BRPOP|wb|list|2.0.0||(<!key>)+ <%timeout-block>|Takes the last element of a list. Waits if all lists are empty.
BRPOPLPUSH|wb|list|2.2.0|\`BLMOVE\` with the \`RIGHT\` and \`LEFT\` arguments|<!source> <!destination> <%timeout-block>|Moves the last element of a list to the front of another. Waits if the list is empty.
BZMOVE|wb|zset|8.12.0||<!source> <!destination> {MIN¦MAX} <%timeout-block> [COUNT <#popcount>]|Moves members with the lowest or highest scores to another sorted set. Waits if it is empty.
BZMPOP|wb|zset|7.0.0||<%timeout-block> <#numkeys> (<!key>)+ {MIN¦MAX} [COUNT <#popcount>]|Takes members from the first sorted set that is not empty. Waits if all are empty.
BZPOPMAX|wb|zset|5.0.0||(<!key>)+ <%timeout-block>|Takes the member with the highest score. Waits if all sorted sets are empty.
BZPOPMIN|wb|zset|5.0.0||(<!key>)+ <%timeout-block>|Takes the member with the lowest score. Waits if all sorted sets are empty.
CF.ADD|w|cuckoo|1.0.0||<!key> <item>|Adds an item to a cuckoo filter. The same item can be in it several times.
CF.ADDNX|w|cuckoo|1.0.0||<!key> <item>|Adds an item to a cuckoo filter if it is not in it yet.
CF.COMPACT|r|cuckoo|2.2.0||<!key>|Makes a cuckoo filter smaller by moving items together.
CF.COUNT|r|cuckoo|1.0.0||<!key> <item>|Estimates how often an item is in a cuckoo filter.
CF.DEBUG|r|cuckoo|1.0.0||<!key>|Shows internal details about a cuckoo filter.
CF.DEL|w|cuckoo|1.0.0||<!key> <item>|Deletes an item from a cuckoo filter once.
CF.EXISTS|r|cuckoo|1.0.0||<!key> <item>|Asks a cuckoo filter if it holds an item. \`0\` means certainly not, \`1\` means probably.
CF.INFO|r|cuckoo|1.0.0||<!key>|Shows details about a cuckoo filter.
CF.INSERT|w|cuckoo|1.0.0||<!key> [CAPACITY <#capacity>] [NOCREATE] ITEMS (<item>)+|Adds items to a cuckoo filter, and sets how it is created if it is missing.
CF.INSERTNX|w|cuckoo|1.0.0||<!key> [CAPACITY <#capacity>] [NOCREATE] ITEMS (<item>)+|Adds items to a cuckoo filter that are not in it yet.
CF.LOADCHUNK|w|cuckoo|1.0.0||<!key> <#iterator> <data>|Restores a part of a cuckoo filter that \`CF.SCANDUMP\` saved.
CF.MEXISTS|r|cuckoo|1.0.0||<!key> (<item>)+|Asks a cuckoo filter about several items.
CF.RESERVE|w|cuckoo|1.0.0||<!key> <#capacity> [BUCKETSIZE <#bucketsize>] [MAXITERATIONS <#maxiterations>] [EXPANSION <#expansion>]|Creates a cuckoo filter.
CF.SCANDUMP|r|cuckoo|1.0.0||<!key> <#iterator>|Saves a cuckoo filter in parts.
CLIENT|||2.4.0|||Shows and manages connections.
CLIENT CACHING|||6.0.0||{YES¦NO}|Says if the keys of the next command are tracked for the cache of the client.
CLIENT GETNAME|||2.6.9|||Shows the name of this connection.
CLIENT GETREDIR|||6.0.0|||Shows to which connection messages about changed keys go.
CLIENT HELP|||5.0.0|||Shows help about these commands.
CLIENT ID|||5.0.0|||Shows the number of this connection.
CLIENT INFO|||6.2.0|||Shows details about this connection.
CLIENT KILL|ad||2.4.0||[<old-format>] [ID <#client-id>] [TYPE {NORMAL¦MASTER¦SLAVE¦REPLICA¦PUBSUB}] [USER <username>] [ADDR <addr>] [LADDR <laddr>] [SKIPME {YES¦NO}] [MAXAGE <#maxage>]|Closes connections.
CLIENT LIST|ad||2.4.0||[TYPE {NORMAL¦MASTER¦REPLICA¦PUBSUB}] [ID (<#client-id>)+]|Lists the open connections.
CLIENT NO-EVICT|ad||7.0.0||{ON¦OFF}|Protects this connection from being closed when memory gets low.
CLIENT NO-TOUCH|||7.2.0||{ON¦OFF}|With \`ON\`, reading a key does not count as use of the key.
CLIENT PAUSE|ad||3.0.0||<#timeout-ms> [{WRITE¦ALL}]|Lets commands of all clients wait for a while.
CLIENT REPLY|||3.2.0||{ON¦OFF¦SKIP}|Turns the answers of the server on or off.
CLIENT SETINFO|||7.2.0||{LIB-NAME <libname>¦LIB-VER <libver>}|Saves the name or version of the client library.
CLIENT SETNAME|||2.6.9||<connection-name>|Gives this connection a name.
CLIENT TRACKING|||6.0.0||{ON¦OFF} [REDIRECT <#client-id>] [(PREFIX <prefix>)+] [BCAST] [OPTIN] [OPTOUT] [NOLOOP]|Lets the server tell this client when keys change, for a cache in the client.
CLIENT TRACKINGINFO|||6.2.0|||Shows how changed keys are tracked for this connection.
CLIENT UNBLOCK|ad||5.0.0||<#client-id> [{TIMEOUT¦ERROR}]|Wakes up another connection that waits in a command such as \`BLPOP\`.
CLIENT UNPAUSE|ad||6.2.0|||Ends the effect of \`CLIENT PAUSE\`.
CLUSTER|||3.0.0|||Shows and manages a Redis Cluster.
CLUSTER ADDSLOTS|ad||3.0.0||(<#slot>)+|Gives hash slots to this node.
CLUSTER ADDSLOTSRANGE|ad||7.0.0||(<#start-slot> <#end-slot>)+|Gives ranges of hash slots to this node.
CLUSTER BUMPEPOCH|ad||3.0.0|||Raises the version number of the cluster configuration.
CLUSTER COUNT-FAILURE-REPORTS|ad||3.0.0||<node-id>|Counts the nodes that report another node as failed.
CLUSTER COUNTKEYSINSLOT|||3.0.0||<#slot>|Counts the keys in a hash slot.
CLUSTER DELSLOTS|ad||3.0.0||(<#slot>)+|Takes hash slots away from a node. The cluster cannot answer for them then.
CLUSTER DELSLOTSRANGE|ad||7.0.0||(<#start-slot> <#end-slot>)+|Takes ranges of hash slots away from a node.
CLUSTER FAILOVER|ad||3.0.0||[{FORCE¦TAKEOVER}]|Makes this replica the new master.
CLUSTER FLUSHSLOTS|ad||3.0.0|||Deletes all information about hash slots from this node.
CLUSTER FORGET|ad||3.0.0||<node-id>|Removes a node from the list of known nodes.
CLUSTER GETKEYSINSLOT|||3.0.0||<#slot> <#popcount>|Lists keys in a hash slot.
CLUSTER HELP|||5.0.0|||Shows help about these commands.
CLUSTER INFO|||3.0.0|||Shows the state of the cluster.
CLUSTER KEYSLOT|||3.0.0||<!key>|Shows to which hash slot a key belongs.
CLUSTER LINKS|||7.0.0|||Lists the connections to the other nodes.
CLUSTER MEET|ad||3.0.0||<ip> <#port> [<#cluster-bus-port>]|Adds a node to the cluster.
CLUSTER MIGRATION|ad||8.4.0||{IMPORT (<#start-slot> <#end-slot>)+¦CANCEL {ID <task-id>¦ALL}¦STATUS [ID <task-id>] [ALL]}|Moves hash slots to this node, or shows and stops such a move.
CLUSTER MYID|||3.0.0|||Shows the ID of this node.
CLUSTER MYSHARDID|||7.2.0|||Shows the ID of the shard of this node.
CLUSTER NODES|||3.0.0|||Lists the nodes with their state and hash slots.
CLUSTER REPLICAS|ad||5.0.0||<node-id>|Lists the replicas of a master.
CLUSTER REPLICATE|ad||3.0.0||<node-id>|Makes this node a replica of a master.
CLUSTER RESET|ad||3.0.0||[{HARD¦SOFT}]|Takes this node out of the cluster. On a replica, all keys are deleted too.
CLUSTER SAVECONFIG|ad||3.0.0|||Saves the cluster configuration to disk.
CLUSTER SET-CONFIG-EPOCH|ad||3.0.0||<#config-epoch>|Sets the version number of the configuration for a new node.
CLUSTER SETSLOT|ad||3.0.0||<#slot> {IMPORTING <node-id>¦MIGRATING <node-id>¦NODE <node-id>¦STABLE}|Changes the state of a hash slot, for moving it.
CLUSTER SHARDS|||7.0.0|||Lists the shards with their hash slots and nodes.
CLUSTER SLAVES|ad||3.0.0|\`CLUSTER REPLICAS\`|<node-id>|Lists the replicas of a master.
CLUSTER SLOT-STATS|||8.2.0||{SLOTSRANGE <#start-slot> <#end-slot>¦ORDERBY <metric> [LIMIT <#limit>] [{ASC¦DESC}]}|Shows how much the hash slots of this node are used.
CLUSTER SLOTS|||3.0.0|\`CLUSTER SHARDS\`||Lists the hash slots with their nodes.
CLUSTER SYNCSLOTS|ad||8.4.0||<subcommand> [(<arg>)+]|Used by the nodes among themselves when hash slots move.
CMS.INCRBY|w|cms|2.0.0||<!key> (<item> <#increment>)+|Raises the count of items in a count-min sketch.
CMS.INFO|r|cms|2.0.0||<!key>|Shows details about a count-min sketch.
CMS.INITBYDIM|w|cms|2.0.0||<!key> <#width> <#depth> [CELL_SIZE <#size>]|Creates a count-min sketch with a fixed size.
CMS.INITBYPROB|w|cms|2.0.0||<!key> <%error> <%probability> [CELL_SIZE <#size>]|Creates a count-min sketch for a wanted exactness.
CMS.MERGE|w|cms|2.0.0||<!key> <#numKeys> (<!source>)+ [WEIGHTS (<%weight>)+]|Adds several count-min sketches together.
CMS.QUERY|r|cms|2.0.0||<!key> (<item>)+|Estimates how often items were counted. The number can be too high, never too low.
COMMAND|||2.8.13|||Shows details about all commands.
COMMAND COUNT|||2.8.13|||Counts the commands.
COMMAND DOCS|||7.0.0||[(<command>)+]|Shows the documentation of commands.
COMMAND GETKEYS|||2.8.13||<command> [(<arg>)+]|Shows which arguments of a command are keys.
COMMAND GETKEYSANDFLAGS|||7.0.0||<command> [(<arg>)+]|Shows the keys of a command, and how it uses them.
COMMAND HELP|||5.0.0|||Shows help about these commands.
COMMAND INFO|||2.8.13||[(<command>)+]|Shows details about some commands.
COMMAND LIST|||7.0.0||[FILTERBY {MODULE <module-name>¦ACLCAT <category>¦PATTERN <?pattern>}]|Lists the names of commands.
CONFIG|||2.0.0|||Reads and changes the settings of the running server.
CONFIG GET|ad||2.0.0||(<parameter>)+|Shows settings.
CONFIG HELP|||5.0.0|||Shows help about these commands.
CONFIG RESETSTAT|ad||2.0.0|||Sets the counters of \`INFO\` to zero.
CONFIG REWRITE|ad||2.8.0|||Saves the current settings to \`redis.conf\`.
CONFIG SET|ad||2.0.0||(<parameter> <value>)+|Changes settings of the running server. After a restart, the old values are back, except with \`CONFIG REWRITE\`.
COPY|w||6.2.0||<!source> <!destination> [DB <#destination-db>] [REPLACE]|Copies a key.
DBSIZE|r||1.0.0|||Counts the keys of the database.
DEBUG|ad||1.0.0||<subcommand> [(<arg>)+]|Commands for developers of Redis.
DECR|w|string|1.0.0||<!key>|Lowers a number by 1.
DECRBY|w|string|1.0.0||<!key> <#decrement>|Subtracts from a number.
DEL|w||1.0.0||(<!key>)+|Deletes keys.
DELEX|w|string|8.4.0||<!key> [{IFEQ <ifeq-value>¦IFNE <ifne-value>¦IFDEQ <ifdeq-digest>¦IFDNE <ifdne-digest>}]|Deletes a key if its value fits a condition.
DIGEST|r|string|8.4.0||<!key>|Shows a checksum of a value.
DISCARD|||2.0.0|||Drops the transaction. None of its commands runs.
DUMP|r||2.6.0||<!key>|Shows the value of a key in the binary format of Redis, for \`RESTORE\`.
ECHO|||1.0.0||<message>|Sends the text back.
EVAL|||2.6.0||<script> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a Lua script on the server. Nothing else runs in the meantime.
EVALSHA|||2.6.0||<sha1> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a saved Lua script by its SHA1 number.
EVALSHA_RO|r||7.0.0||<sha1> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a saved Lua script that only reads.
EVAL_RO|r||7.0.0||<script> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a Lua script that only reads.
EXEC|||1.2.0|||Runs all commands of the transaction, without others in between.
EXISTS|r||1.0.0||(<!key>)+|Counts how many of the keys exist.
EXPIRE|w||1.0.0||<!key> <#seconds> [{NX¦XX¦GT¦LT}]|Lets a key disappear after a number of seconds.
EXPIREAT|w||1.2.0||<!key> <@unix-time-seconds> [{NX¦XX¦GT¦LT}]|Lets a key disappear at a moment, given in Unix seconds.
EXPIRETIME|r||7.0.0||<!key>|Shows when a key disappears, in Unix seconds.
FAILOVER|ad||6.2.0||[TO <host> <#port> [FORCE]] [ABORT] [TIMEOUT <#milliseconds>]|Lets a replica take over from this master in an orderly way.
FCALL|||7.0.0||<function> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a function of a library.
FCALL_RO|r||7.0.0||<function> <#numkeys> [(<!key>)+] [(<arg>)+]|Runs a function that only reads.
FLUSHALL|wd||1.0.0||[{ASYNC¦SYNC}]|Deletes all keys of all databases.
FLUSHDB|wd||1.0.0||[{ASYNC¦SYNC}]|Deletes all keys of the current database.
FT.AGGREGATE|r||1.1.0||<indexname> <query> [VERBATIM] [TIMEOUT <#timeout-ms>] [LOAD {*¦<#count> (<field>)+}] [(GROUPBY <#nargs> (<property>)+ [(REDUCE {{COUNT¦COUNT_DISTINCT¦COUNT_DISTINCTISH¦SUM¦MIN¦MAX¦AVG¦STDDEV¦QUANTILE¦TOLIST¦FIRST_VALUE¦RANDOM_SAMPLE} <#nargs> (<arg>)+¦COLLECT <#nargs> FIELDS {*¦<#num_fields> (<field>)+} [SORTBY <#nargs> (<field> [{ASC¦DESC}])+] [LIMIT <#offset> <#popcount>] [DISTINCT]} [AS <name>])+])+] [SORTBY <#nargs> [(<property> [{ASC¦DESC}])+] [MAX <#num>]] [(APPLY <expression> AS <name>)+] [LIMIT <#offset> <#num>] [FILTER <condition>] [WITHCURSOR [COUNT <#read_size>] [MAXIDLE <#idle_time>]] [PARAMS <#nargs> (<name> <value>)+] [DIALECT <#dialect>]|Searches an index and groups, calculates or sorts the results.
FT.ALIASADD|w||1.0.0||<alias> <indexname>|Gives an index a second name.
FT.ALIASDEL|w||1.0.0||<alias>|Deletes a second name of an index.
FT.ALIASLIST|r||8.10.0||<indexname>|Lists the other names of an index.
FT.ALIASUPDATE|w||1.0.0||<alias> <indexname>|Lets a second name point to another index.
FT.ALTER|w||1.0.0||<indexname> [SKIPINITIALSCAN] SCHEMA ADD <field_name> [AS <alias>] {TEXT¦TAG¦NUMERIC¦GEO¦GEOSHAPE [{SPHERICAL¦FLAT}]¦VECTOR <algorithm> <#nargs> (<vector-setting> <value>)+} [WEIGHT <%fieldweight>] [PHONETIC <phonetic>] [SEPARATOR <separator>] [CASESENSITIVE] [NOSTEM] [WITHSUFFIXTRIE] [INDEXEMPTY] [INDEXMISSING] [SORTABLE [UNF]] [NOINDEX]|Adds a field to an index.
FT.CONFIG GET|r||1.0.0||<option>|Shows settings of the search.
FT.CONFIG HELP|r||1.0.0|||Shows help about these commands.
FT.CONFIG SET|w||1.0.0||<option> <value>|Changes a setting of the search.
FT.CREATE|w||1.0.0||<indexname> [ON {HASH¦JSON}] [INDEXALL {ENABLE¦DISABLE}] [PREFIX <#count> (<prefix>)+] [FILTER <condition>] [LANGUAGE <default_lang>] [LANGUAGE_FIELD <lang_attribute>] [SCORE <%default_score>] [SCORE_FIELD <score_attribute>] [PAYLOAD_FIELD <payload_attribute>] [MAXTEXTFIELDS] [TEMPORARY <%seconds>] [NOOFFSETS] [NOHL] [NOFIELDS] [NOFREQS] [STOPWORDS <#count> [(<stopword>)+]] [SKIPINITIALSCAN] SCHEMA (<field_name> [AS <alias>] {TEXT¦TAG¦NUMERIC¦GEO¦GEOSHAPE [{SPHERICAL¦FLAT}]¦VECTOR <algorithm> <#nargs> (<vector-setting> <value>)+} [WEIGHT <%fieldweight>] [PHONETIC <phonetic>] [SEPARATOR <separator>] [CASESENSITIVE] [NOSTEM] [WITHSUFFIXTRIE] [INDEXEMPTY] [INDEXMISSING] [SORTABLE [UNF]] [NOINDEX])+|Creates a search index over hashes or JSON.
FT.CURSOR DEL|r||1.1.0||<indexname> <#cursor_id>|Ends reading results step by step.
FT.CURSOR READ|r||1.1.0||<indexname> <#cursor_id> [COUNT <#read_size>]|Reads the next results.
FT.DICTADD|w||1.4.0||<dict> (<term>)+|Adds words to a dictionary.
FT.DICTDEL|w||1.4.0||<dict> (<term>)+|Deletes words from a dictionary.
FT.DICTDUMP|r||1.4.0||<dict>|Lists all words of a dictionary.
FT.DROPINDEX|wd||2.0.0||<indexname> [DD]|Deletes a search index. The keys stay, except with \`DD\`.
FT.EXPLAIN|r||1.0.0||<indexname> <query> [DIALECT <#dialect>]|Shows how the search reads a query, without running it.
FT.EXPLAINCLI|r||1.0.0||<indexname> <query> [DIALECT <#dialect>]|Shows how the search reads a query, in a form for people.
FT.HYBRID|r||8.4.0||<indexname> SEARCH <query> [SCORER <scorer>] [YIELD_SCORE_AS <yield_score_as>] VSIM <field> <vector> [{KNN <#count> K <#k> [EF_RUNTIME <#ef_runtime>] [RERANK <rerank>] [SHARD_K_RATIO <%shard_k_ratio>] [YIELD_SCORE_AS <yield_score_as>]¦RANGE <#count> RADIUS <%radius> [EPSILON <%epsilon>] [RERANK <rerank>] [YIELD_SCORE_AS <yield_score_as>]}] [FILTER <#count> <filter_expression> [POLICY {ADHOC¦BATCHES [BATCH_SIZE <#batch_size_value>]}]] [COMBINE {RRF <#count> [CONSTANT <%constant>] [WINDOW <#window>]¦LINEAR <#count> [ALPHA <%alpha> BETA <%beta>] [WINDOW <#window>]} [YIELD_SCORE_AS <yield_score_as>]] [LIMIT <#offset> <#num>] [{SORTBY <sortby> [{ASC¦DESC}]¦NOSORT}] [EXPLAINSCORE] [PARAMS <#nargs> (<name> <value>)+] [TIMEOUT <#timeout-ms>] [FORMAT <format>] [LOAD {*¦<#count> (<field>)+}] [GROUPBY <#nproperties> (<property>)+ [(REDUCE {{COUNT¦COUNT_DISTINCT¦COUNT_DISTINCTISH¦SUM¦MIN¦MAX¦AVG¦STDDEV¦QUANTILE¦TOLIST¦FIRST_VALUE¦RANDOM_SAMPLE} <#nargs> (<arg>)+¦COLLECT <#nargs> FIELDS {*¦<#num_fields> (<field>)+} [SORTBY <#nargs> (<field> [{ASC¦DESC}])+] [LIMIT <#offset> <#popcount>] [DISTINCT]} [AS <name>])+]] [(APPLY <expression> AS <name>)+] [FILTER <condition>]|Searches by text and by similarity of vectors together.
FT.INFO|r||1.0.0||<indexname>|Shows details about an index.
FT.PROFILE|r||2.2.0||<indexname> {SEARCH¦AGGREGATE¦HYBRID} [LIMITED] QUERY <query>|Runs a search and shows where the time goes.
FT.SEARCH|r||1.0.0||<indexname> <query> [NOCONTENT] [VERBATIM] [NOSTOPWORDS] [WITHSCORES] [WITHPAYLOADS] [WITHSORTKEYS] [(FILTER <numeric_field> <%min> <%max>)+] [(GEOFILTER <geo_field> <%lon> <%lat> <%radius> {m¦km¦mi¦ft})+] [INKEYS <#count> (<key>)+] [INFIELDS <#count> (<field>)+] [RETURN <#count> (<identifier> [AS <property>])+] [SUMMARIZE [FIELDS <#count> (<field>)+] [FRAGS <#num>] [LEN <#fragsize>] [SEPARATOR <separator>]] [HIGHLIGHT [FIELDS <#count> (<field>)+] [TAGS <open> <close>]] [SLOP <#slop>] [TIMEOUT <#timeout-ms>] [INORDER] [LANGUAGE <language>] [EXPANDER <expander>] [SCORER <scorer>] [EXPLAINSCORE] [PAYLOAD <payload>] [SORTBY <sortby> [{ASC¦DESC}]] [LIMIT <#offset> <#num>] [PARAMS <#nargs> (<name> <value>)+] [DIALECT <#dialect>]|Searches an index.
FT.SPELLCHECK|r||1.4.0||<indexname> <query> [DISTANCE <#distance>] [TERMS {INCLUDE¦EXCLUDE} <dictionary> [(<terms>)+]] [DIALECT <#dialect>]|Suggests corrections for misspelled words of a query.
FT.SUGADD|w||1.0.0||<!key> <string> <%score> [INCR] [PAYLOAD <payload>]|Adds a text for suggestions while typing.
FT.SUGDEL|w||1.0.0||<!key> <string>|Deletes a text from the suggestions.
FT.SUGGET|r||1.0.0||<!key> <prefix> [FUZZY] [WITHSCORES] [WITHPAYLOADS] [MAX <#max>]|Shows suggestions for the beginning of a word.
FT.SUGLEN|r||1.0.0||<!key>|Counts the saved suggestions.
FT.SYNDUMP|r||1.2.0||<indexname>|Lists the groups of words with the same meaning.
FT.SYNUPDATE|w||1.2.0||<indexname> <synonym_group_id> [SKIPINITIALSCAN] (<term>)+|Adds words to a group with the same meaning.
FT.TAGVALS|rd||1.0.0||<indexname> <field_name>|Lists all values of a tag field.
FUNCTION|||7.0.0|||Manages libraries with functions.
FUNCTION DELETE|w||7.0.0||<library-name>|Deletes a library with its functions.
FUNCTION DUMP|||7.0.0|||Shows all libraries in binary form, for \`FUNCTION RESTORE\`.
FUNCTION FLUSH|w||7.0.0||[{ASYNC¦SYNC}]|Deletes all libraries.
FUNCTION HELP|||7.0.0|||Shows help about these commands.
FUNCTION KILL|||7.0.0|||Stops a function that is running and has not written anything yet.
FUNCTION LIST|||7.0.0||[LIBRARYNAME <library-name-pattern>] [WITHCODE]|Lists the libraries with their functions.
FUNCTION LOAD|w||7.0.0||[REPLACE] <function-code>|Saves a library on the server.
FUNCTION RESTORE|w||7.0.0||<serialized-value> [{FLUSH¦APPEND¦REPLACE}]|Restores libraries from the output of \`FUNCTION DUMP\`.
FUNCTION STATS|||7.0.0|||Shows the function that is running now.
GEOADD|w|zset|3.2.0||<!key> [{NX¦XX}] [CH] (<%longitude> <%latitude> <member>)+|Saves places with longitude and latitude.
GEODIST|r|zset|3.2.0||<!key> <member1> <member2> [{M¦KM¦FT¦MI}]|Shows the distance between two places.
GEOHASH|r|zset|3.2.0||<!key> [(<member>)+]|Shows places as geohash texts.
GEOPOS|r|zset|3.2.0||<!key> [(<member>)+]|Shows longitude and latitude of places.
GEORADIUS|w|zset|3.2.0|\`GEOSEARCH\` and \`GEOSEARCHSTORE\` with the \`BYRADIUS\` argument|<!key> <%longitude> <%latitude> <%radius> {M¦KM¦FT¦MI} [WITHCOORD] [WITHDIST] [WITHHASH] [COUNT <#popcount> [ANY]] [{ASC¦DESC}] [{STORE <!storekey>¦STOREDIST <!storedistkey>}]|Finds places around a point.
GEORADIUSBYMEMBER|w|zset|3.2.0|\`GEOSEARCH\` and \`GEOSEARCHSTORE\` with the \`BYRADIUS\` and \`FROMMEMBER\` arguments|<!key> <member> <%radius> {M¦KM¦FT¦MI} [WITHCOORD] [WITHDIST] [WITHHASH] [COUNT <#popcount> [ANY]] [{ASC¦DESC}] [{STORE <!storekey>¦STOREDIST <!storedistkey>}]|Finds places around a saved place.
GEORADIUSBYMEMBER_RO|r|zset|3.2.10|\`GEOSEARCH\` with the \`BYRADIUS\` and \`FROMMEMBER\` arguments|<!key> <member> <%radius> {M¦KM¦FT¦MI} [WITHCOORD] [WITHDIST] [WITHHASH] [COUNT <#popcount> [ANY]] [{ASC¦DESC}]|Finds places around a saved place, and never writes.
GEORADIUS_RO|r|zset|3.2.10|\`GEOSEARCH\` with the \`BYRADIUS\` argument|<!key> <%longitude> <%latitude> <%radius> {M¦KM¦FT¦MI} [WITHCOORD] [WITHDIST] [WITHHASH] [COUNT <#popcount> [ANY]] [{ASC¦DESC}]|Finds places around a point, and never writes.
GEOSEARCH|r|zset|6.2.0||<!key> {FROMMEMBER <member>¦FROMLONLAT <%longitude> <%latitude>} {BYRADIUS <%radius> {M¦KM¦FT¦MI}¦BYBOX <%width> <%height> {M¦KM¦FT¦MI}} [{ASC¦DESC}] [COUNT <#popcount> [ANY]] [WITHCOORD] [WITHDIST] [WITHHASH]|Finds places in a circle or rectangle.
GEOSEARCHSTORE|w|zset|6.2.0||<!destination> <!source> {FROMMEMBER <member>¦FROMLONLAT <%longitude> <%latitude>} {BYRADIUS <%radius> {M¦KM¦FT¦MI}¦BYBOX <%width> <%height> {M¦KM¦FT¦MI}} [{ASC¦DESC}] [COUNT <#popcount> [ANY]] [STOREDIST]|Finds places in a circle or rectangle, and saves them in a key.
GET|r|string|1.0.0||<!key>|Reads the value of a key.
GETBIT|r|string|2.2.0||<!key> <#bitpos>|Reads one bit.
GETDEL|w|string|6.2.0||<!key>|Reads the value of a key and deletes it.
GETEX|w|string|6.2.0||<!key> [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦PERSIST}]|Reads the value of a key and changes its lifetime.
GETRANGE|r|string|2.4.0||<!key> <#start-range> <#end-range>|Reads a part of a text value.
GETSET|w|string|1.0.0|\`SET\` with the \`GET\` argument|<!key> <value>|Writes a new value and shows the old one.
HDEL|w|hash|2.0.0||<!key> (<field>)+|Deletes fields of a hash.
HELLO|||6.0.0||[<#protover> [AUTH <username> <password>] [SETNAME <clientname>]]|Starts the connection with a version of the protocol, and can log in too.
HEXISTS|r|hash|2.0.0||<!key> <field>|Checks if a hash has a field.
HEXPIRE|w|hash|7.4.0||<!key> <#seconds> [{NX¦XX¦GT¦LT}] FIELDS <#numfields> (<field>)+|Lets fields of a hash disappear after a number of seconds.
HEXPIREAT|w|hash|7.4.0||<!key> <@unix-time-seconds> [{NX¦XX¦GT¦LT}] FIELDS <#numfields> (<field>)+|Lets fields of a hash disappear at a moment, given in Unix seconds.
HEXPIRETIME|r|hash|7.4.0||<!key> FIELDS <#numfields> (<field>)+|Shows when fields of a hash disappear, in Unix seconds.
HGET|r|hash|2.0.0||<!key> <field>|Reads one field of a hash.
HGETALL|r|hash|2.0.0||<!key>|Reads all fields of a hash with their values.
HGETDEL|w|hash|8.0.0||<!key> FIELDS <#numfields> (<field>)+|Reads fields of a hash and deletes them.
HGETEX|w|hash|8.0.0||<!key> [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦PERSIST}] FIELDS <#numfields> (<field>)+|Reads fields of a hash and changes their lifetime.
HIMPORT||hash|8.10.0|||Writes many hashes with the same fields quickly.
HIMPORT DISCARD||hash|8.10.0||<fieldset-name>|Deletes a prepared set of fields.
HIMPORT DISCARDALL||hash|8.10.0|||Deletes all prepared sets of fields of this connection.
HIMPORT PREPARE||hash|8.10.0||<fieldset-name> (<field>)+|Saves a set of field names under a name, for this connection.
HIMPORT SET|w|hash|8.10.0||<!key> <fieldset-name> (<value>)+|Writes a hash with the fields of a prepared set.
HINCRBY|w|hash|2.0.0||<!key> <field> <#increment>|Adds a whole number to a field of a hash.
HINCRBYFLOAT|w|hash|2.6.0||<!key> <field> <%increment>|Adds a decimal number to a field of a hash.
HKEYS|r|hash|2.0.0||<!key>|Lists the names of all fields of a hash.
HLEN|r|hash|2.0.0||<!key>|Counts the fields of a hash.
HMGET|r|hash|2.0.0||<!key> (<field>)+|Reads several fields of a hash.
HMSET|w|hash|2.0.0|\`HSET\` with multiple field-value pairs|<!key> (<field> <value>)+|Writes several fields of a hash.
HOTKEYS|||8.6.0|||Finds keys that cost much time or traffic.
HOTKEYS GET|ad||8.6.0|||Shows the keys that were found.
HOTKEYS HELP|||8.6.1|||Shows help about these commands.
HOTKEYS RESET|ad||8.6.0|||Deletes the results and frees the memory.
HOTKEYS START|ad||8.6.0||METRICS <#count> [CPU] [NET] [COUNT <#k>] [DURATION <#seconds>] [SAMPLE <#ratio>] [SLOTS <#count> (<#slot>)+]|Starts to watch which keys are used most.
HOTKEYS STOP|ad||8.6.0|||Stops watching. The results stay.
HPERSIST|w|hash|7.4.0||<!key> FIELDS <#numfields> (<field>)+|Removes the lifetime of fields of a hash, so that they stay.
HPEXPIRE|w|hash|7.4.0||<!key> <#milliseconds> [{NX¦XX¦GT¦LT}] FIELDS <#numfields> (<field>)+|Lets fields of a hash disappear after a number of milliseconds.
HPEXPIREAT|w|hash|7.4.0||<!key> <@unix-time-milliseconds> [{NX¦XX¦GT¦LT}] FIELDS <#numfields> (<field>)+|Lets fields of a hash disappear at a moment, given in Unix milliseconds.
HPEXPIRETIME|r|hash|7.4.0||<!key> FIELDS <#numfields> (<field>)+|Shows when fields of a hash disappear, in Unix milliseconds.
HPTTL|r|hash|7.4.0||<!key> FIELDS <#numfields> (<field>)+|Shows the remaining lifetime of fields of a hash in milliseconds.
HRANDFIELD|r|hash|6.2.0||<!key> [<#randcount> [WITHVALUES]]|Shows random fields of a hash.
HSCAN|r|hash|2.8.0||<!key> <#cursor> [MATCH <?pattern>] [COUNT <#scancount>] [NOVALUES]|Reads the fields of a hash step by step.
HSET|w|hash|2.0.0||<!key> (<field> <value>)+|Writes fields of a hash. Creates the hash if it is missing.
HSETEX|w|hash|8.0.0||<!key> [{FNX¦FXX}] [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦KEEPTTL}] FIELDS <#numfields> (<field> <value>)+|Writes fields of a hash with a lifetime.
HSETNX|w|hash|2.0.0||<!key> <field> <value>|Writes a field of a hash if it does not exist yet.
HSTRLEN|r|hash|3.2.0||<!key> <field>|Shows the length of the value of a field.
HTTL|r|hash|7.4.0||<!key> FIELDS <#numfields> (<field>)+|Shows the remaining lifetime of fields of a hash in seconds.
HVALS|r|hash|2.0.0||<!key>|Reads the values of all fields of a hash.
INCR|w|string|1.0.0||<!key>|Raises a number by 1. A missing key counts as 0.
INCRBY|w|string|1.0.0||<!key> <#increment>|Adds a whole number.
INCRBYFLOAT|w|string|2.6.0||<!key> <%increment>|Adds a decimal number.
INCREX|w|string|8.8.0||<!key> [{BYFLOAT <%float>¦BYINT <#integer>}] [SATURATE] [LBOUND <lowerbound>] [UBOUND <upperbound>] [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦PERSIST}] [ENX]|Adds a number, with limits and a lifetime.
INFO|d||1.0.0||[(<section>)+]|Shows the state of the server: version, memory, clients, replication and more.
JSON.ARRAPPEND|w|json|1.0.0||<!key> <path> (<json>)+|Adds values at the end of a JSON array.
JSON.ARRINDEX|r|json|1.0.0||<!key> <path> <json-value> [<#start-range> [<#end-range>]]|Finds the position of a value in a JSON array.
JSON.ARRINSERT|w|json|1.0.0||<!key> <path> <#index> (<json>)+|Inserts values into a JSON array.
JSON.ARRLEN|r|json|1.0.0||<!key> [<path>]|Shows the length of a JSON array.
JSON.ARRPOP|w|json|1.0.0||<!key> [FORMAT {STRINGS¦EXPAND1¦EXPAND}] [<path> [<#index>]]|Removes a value from a JSON array and shows it. Without a position, the last one.
JSON.ARRTRIM|w|json|1.0.0||<!key> <path> <#start-range> <#end-range>|Keeps only a range of a JSON array.
JSON.CLEAR|w|json|2.0.0||<!key> [<path>]|Empties arrays and objects, and sets numbers to 0.
JSON.DEBUG|r|json|1.0.0||{MEMORY¦HELP} [<!key>] [<path>]|Shows internal details, such as the memory of a JSON value.
JSON.DEL|w|json|1.0.0||<!key> [<path>]|Deletes a JSON value.
JSON.FORGET|w|json|1.0.0||<!key> [<path>]|Deletes a JSON value, like \`JSON.DEL\`.
JSON.GET|r|json|1.0.0||<!key> [INDENT <indent>] [NEWLINE <newline>] [SPACE <space>] [FORMAT {STRING¦EXPAND1¦EXPAND}] [(<path>)+]|Reads JSON values.
JSON.MERGE|w|json|2.6.0||<!key> <path> <json> [FORMAT {STRING¦JSON¦BSON}]|Merges JSON into a value. A field with \`null\` is deleted.
JSON.MGET|r|json|1.0.0||(<!key>)+ <path>|Reads the same path from several keys.
JSON.MSET|w|json|2.6.0||(<!key> <path> <json>)+|Writes several JSON values.
JSON.NUMINCRBY|w|json|1.0.0||<!key> <path> <%number>|Adds a number to a JSON number.
JSON.NUMMULTBY|w|json|1.0.0||<!key> <path> <%number>|Multiplies a JSON number.
JSON.NUMPOWBY|w|json|1.0.0||<!key> <path> <%number>|Raises a JSON number to a power.
JSON.OBJKEYS|r|json|1.0.0||<!key> [<path>]|Lists the keys of a JSON object.
JSON.OBJLEN|r|json|1.0.0||<!key> [<path>]|Counts the keys of a JSON object.
JSON.RESP|r|json|1.0.0||<!key> [<path>]|Shows JSON in the format of the Redis protocol.
JSON.SET|w|json|1.0.0||<!key> <path> <json> [{NX¦XX}] [FPHA {BF16¦FP16¦FP32¦FP64}] [FORMAT {STRING¦JSON¦BSON}]|Writes a JSON value.
JSON.STRAPPEND|w|json|1.0.0||<!key> [<path>] <json-string>|Adds text to a JSON text.
JSON.STRLEN|r|json|1.0.0||<!key> [<path>]|Shows the length of a JSON text.
JSON.TOGGLE|w|json|2.0.0||<!key> <path>|Changes \`true\` to \`false\` and back.
JSON.TYPE|r|json|1.0.0||<!key> [<path>]|Shows the type of a JSON value.
KEYS|rd||1.0.0||<?pattern>|Lists all keys that fit a pattern. It reads the whole database at once, and other clients wait.
LASTSAVE|ad||1.0.0|||Shows when the database was saved last, in Unix seconds.
LATENCY|||2.8.13|||Shows delays of the server.
LATENCY DOCTOR|ad||2.8.13|||Explains delays and gives advice.
LATENCY GRAPH|ad||2.8.13||<event>|Draws the delays of an event with characters.
LATENCY HELP|||2.8.13|||Shows help about these commands.
LATENCY HISTOGRAM|ad||7.0.0||[(<command>)+]|Shows how long commands take.
LATENCY HISTORY|ad||2.8.13||<event>|Lists the delays of an event.
LATENCY LATEST|ad||2.8.13|||Shows the last delay of each event.
LATENCY RESET|ad||2.8.13||[(<event>)+]|Deletes the collected delays.
LCS|r|string|7.0.0||<!key1> <!key2> [LEN] [IDX] [MINMATCHLEN <#min-match-len>] [WITHMATCHLEN]|Finds the longest sequence of characters that two texts share.
LINDEX|r|list|1.0.0||<!key> <#index>|Reads one element of a list by its position.
LINSERT|w|list|2.2.0||<!key> {BEFORE¦AFTER} <pivot> <element>|Inserts an element before or after another one.
LLEN|r|list|1.0.0||<!key>|Shows the length of a list.
LMOVE|w|list|6.2.0||<!source> <!destination> {LEFT¦RIGHT} {LEFT¦RIGHT}|Moves an element from one list to another.
LMOVEM|w|list|8.10.0||<!source> <!destination> {LEFT¦RIGHT} {LEFT¦RIGHT} [{COUNT <#popcount>¦EXACTLY <#exactly>} {OBO¦BULK}]|Moves several elements from one list to another.
LMPOP|w|list|7.0.0||<#numkeys> (<!key>)+ {LEFT¦RIGHT} [COUNT <#popcount>]|Takes elements from the first list that is not empty.
LOLWUT|r||5.0.0||[VERSION <#version>]|Draws a picture with characters and shows the version.
LPOP|w|list|1.0.0||<!key> [<#popcount>]|Takes elements from the front of a list.
LPOS|r|list|6.0.6||<!key> <element> [RANK <#lposrank>] [COUNT <#num-matches>] [MAXLEN <#maxlen>]|Finds the position of an element in a list.
LPUSH|w|list|1.0.0||<!key> (<element>)+|Adds elements at the front of a list.
LPUSHX|w|list|2.2.0||<!key> (<element>)+|Adds elements at the front of a list, if the list exists.
LRANGE|r|list|1.0.0||<!key> <#start-range> <#end-range>|Reads a range of a list.
LREM|w|list|1.0.0||<!key> <#lremcount> <element>|Deletes elements with a value from a list.
LSET|w|list|1.0.0||<!key> <#index> <element>|Replaces an element of a list by its position.
LTRIM|w|list|1.0.0||<!key> <#start-range> <#end-range>|Keeps only a range of a list, and deletes the rest.
MEMORY|||4.0.0|||Shows how memory is used.
MEMORY DOCTOR|||4.0.0|||Explains problems with memory.
MEMORY HELP|||4.0.0|||Shows help about these commands.
MEMORY MALLOC-STATS|||4.0.0|||Shows details of the memory allocator.
MEMORY PURGE|||4.0.0|||Asks the memory allocator to give back free memory.
MEMORY STATS|||4.0.0|||Shows for what the memory is used.
MEMORY USAGE|r||4.0.0||<!key> [SAMPLES <#memsamples>]|Estimates how many bytes a key needs.
MGET|r|string|1.0.0||(<!key>)+|Reads the values of several keys.
MIGRATE|wd||2.6.0||<host> <#port> <key> <#destination-db> <#timeout-ms> [COPY] [REPLACE] [{AUTH <auth>¦AUTH2 <username> <password>}] [KEYS (<!keys>)+]|Moves keys to another Redis server.
MODULE|||4.0.0|||Manages extensions.
MODULE HELP|||5.0.0|||Shows help about these commands.
MODULE LIST|ad||4.0.0|||Lists the loaded modules.
MODULE LOAD|ad||4.0.0||<path> [(<modargs>)+]|Loads a module. A module can do everything that the server can do.
MODULE LOADEX|ad||7.0.0||<path> [(CONFIG <name> <value>)+] [ARGS (<args>)+]|Loads a module with settings.
MODULE UNLOAD|ad||4.0.0||<name>|Removes a module.
MONITOR|ad||1.0.0|||Shows every command that the server receives. This makes it much slower.
MOVE|w||1.0.0||<!key> <#db>|Moves a key to another database of this server.
MSET|w|string|1.0.1||(<!key> <value>)+|Writes several keys at once.
MSETEX|w|string|8.4.0||<#numkeys> (<!key> <value>)+ [{NX¦XX}] [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦KEEPTTL}]|Writes several keys at once with a lifetime.
MSETNX|w|string|1.0.1||(<!key> <value>)+|Writes several keys if none of them exists.
MULTI|||1.2.0|||Starts a transaction. The following commands wait until \`EXEC\`.
OBJECT|||2.2.3|||Shows internal details about a key.
OBJECT ENCODING|r||2.2.3||<!key>|Shows how Redis saves the value internally.
OBJECT FREQ|r||4.0.0||<!key>|Shows how often a key is used. Needs an LFU policy.
OBJECT HELP|||6.2.0|||Shows help about these commands.
OBJECT IDLETIME|r||2.2.3||<!key>|Shows for how many seconds a key was not used.
OBJECT REFCOUNT|r||2.2.3||<!key>|Shows how many references to the value exist.
PERSIST|w||2.2.0||<!key>|Removes the lifetime of a key, so that it stays.
PEXPIRE|w||2.6.0||<!key> <#milliseconds> [{NX¦XX¦GT¦LT}]|Lets a key disappear after a number of milliseconds.
PEXPIREAT|w||2.6.0||<!key> <@unix-time-milliseconds> [{NX¦XX¦GT¦LT}]|Lets a key disappear at a moment, given in Unix milliseconds.
PEXPIRETIME|r||7.0.0||<!key>|Shows when a key disappears, in Unix milliseconds.
PFADD|w|string|2.8.9||<!key> [(<element>)+]|Adds items to a HyperLogLog, which estimates how many different items it has seen.
PFCOUNT|r|string|2.8.9||(<!key>)+|Estimates the number of different items.
PFDEBUG|wad|string|2.8.9||<subcommand> <!key>|Shows internal details about a HyperLogLog. Only for developers of Redis.
PFMERGE|w|string|2.8.9||<!destkey> [(<!sourcekey>)+]|Puts several HyperLogLogs together.
PFSELFTEST|ad|string|2.8.9|||Tests the HyperLogLog code. Only for developers of Redis.
PING|||1.0.0||[<message>]|Tests the connection. The answer is \`PONG\`.
PSETEX|w|string|2.6.0|\`SET\` with the \`PX\` argument|<!key> <#milliseconds> <value>|Writes a value with a lifetime in milliseconds.
PSUBSCRIBE|||2.0.0||(<?pattern>)+|Receives the messages of all channels that fit a pattern.
PSYNC|ad||2.8.0||<replicationid> <#offset>|Used by replicas to receive the data.
PTTL|r||2.6.0||<!key>|Shows the remaining lifetime of a key in milliseconds. \`-1\` means that it stays, \`-2\` that it does not exist.
PUBLISH|||2.0.0||<channel> <message>|Sends a message to all who listen to a channel now. It is not saved.
PUBSUB|||2.8.0|||Shows details about channels.
PUBSUB CHANNELS|||2.8.0||[<?pattern>]|Lists channels that have listeners.
PUBSUB HELP|||6.2.0|||Shows help about these commands.
PUBSUB NUMPAT|||2.8.0|||Counts the patterns to which clients listen.
PUBSUB NUMSUB|||2.8.0||[(<channel>)+]|Counts the listeners of channels.
PUBSUB SHARDCHANNELS|||7.0.0||[<?pattern>]|Lists shard channels that have listeners.
PUBSUB SHARDNUMSUB|||7.0.0||[(<shardchannel>)+]|Counts the listeners of shard channels.
PUNSUBSCRIBE|||2.0.0||[(<?pattern>)+]|Stops listening to patterns.
QUIT|||1.0.0|just closing the connection||Closes the connection.
RANDOMKEY|r||1.0.0|||Shows a random key.
READONLY|||3.0.0|||Allows this connection to read from a replica in a cluster.
READWRITE|||3.0.0|||Ends the effect of \`READONLY\`.
RENAME|w||1.0.0||<!key> <!newkey>|Renames a key. A key that already has the new name is replaced.
RENAMENX|w||1.0.0||<!key> <!newkey>|Renames a key if the new name is free.
REPLCONF|ad||3.0.0||[(<arg>)+]|Used by replicas to agree on settings.
REPLICAOF|ad||5.0.0||{<host> <#port>¦NO ONE}|Makes this server a replica of another one. Its own keys are deleted.
RESET|||6.2.0|||Resets the connection as if it were new.
RESTORE|wd||2.6.0||<!key> <#ttl> <serialized-value> [REPLACE] [ABSTTL] [IDLETIME <#seconds>] [FREQ <#frequency>]|Creates a key from the output of \`DUMP\`.
RESTORE-ASKING|wd||3.0.0||<!key> <#ttl> <serialized-value> [REPLACE] [ABSTTL] [IDLETIME <#seconds>] [FREQ <#frequency>]|Used by a cluster when it moves keys.
ROLE|ad||2.8.12|||Shows if the server is a master, replica or Sentinel.
RPOP|w|list|1.0.0||<!key> [<#popcount>]|Takes elements from the end of a list.
RPOPLPUSH|w|list|1.2.0|\`LMOVE\` with the \`RIGHT\` and \`LEFT\` arguments|<!source> <!destination>|Moves the last element of a list to the front of another.
RPUSH|w|list|1.0.0||<!key> (<element>)+|Adds elements at the end of a list.
RPUSHX|w|list|2.2.0||<!key> (<element>)+|Adds elements at the end of a list, if the list exists.
SADD|w|set|1.0.0||<!key> (<member>)+|Adds members to a set. Creates the set if it is missing.
SADDEX|w|set|8.12.0||<!key> [{MNX¦MXX}] [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦KEEPTTL}] MEMBERS <#nummembers> (<member>)+|Adds members with a lifetime to a set.
SAVE|ad||1.0.0|||Saves all databases to disk. Other clients wait until it is done.
SCAN|r||2.8.0||<#cursor> [MATCH <?pattern>] [COUNT <#scancount>] [TYPE <type>]|Lists keys step by step, without blocking the server.
SCARD|r|set|1.0.0||<!key>|Counts the members of a set.
SCRIPT|||2.6.0|||Manages the saved Lua scripts.
SCRIPT DEBUG|||3.2.0||{YES¦SYNC¦NO}|Turns the debugger for the next scripts on or off.
SCRIPT EXISTS|||2.6.0||(<sha1>)+|Checks if scripts are saved, by their SHA1 numbers.
SCRIPT FLUSH|||2.6.0||[{ASYNC¦SYNC}]|Forgets all saved scripts.
SCRIPT HELP|||5.0.0|||Shows help about these commands.
SCRIPT KILL|||2.6.0|||Stops a script that is running and has not written anything yet.
SCRIPT LOAD|||2.6.0||<script>|Saves a script without running it, and shows its SHA1 number.
SDIFF|r|set|1.0.0||(<!key>)+|Shows the members of the first set that are in none of the others.
SDIFFCARD|r|set|8.10.0||<#numkeys> (<!key>)+ [LIMIT <#limit>]|Counts the members of the first set that are in none of the others.
SDIFFSTORE|w|set|1.0.0||<!destination> (<!key>)+|Saves the members of the first set that are in none of the others.
SELECT|||1.0.0||<#dbindex>|Changes to another database by its number.
SENTINEL|ad||2.8.4|||Watches masters and replaces them if they fail.
SENTINEL CKQUORUM|ad||2.8.4||<master-name>|Checks if enough Sentinels are there to replace a master.
SENTINEL CONFIG|ad||6.2.0||{SET (<parameter> <value>)+¦GET (<parameter>)+}|Reads or changes settings of the Sentinel.
SENTINEL DEBUG|ad||7.0.0||[(<parameter> <value>)+]|Shows or changes the internal times of the Sentinel.
SENTINEL FAILOVER|ad||2.8.4||<master-name>|Replaces the master now, without asking other Sentinels.
SENTINEL FLUSHCONFIG|ad||2.8.4|||Saves the configuration of the Sentinel to disk.
SENTINEL GET-MASTER-ADDR-BY-NAME|ad||2.8.4||<master-name>|Shows address and port of the current master.
SENTINEL INFO-CACHE|ad||3.2.0||(<nodename>)+|Shows the saved \`INFO\` output of the masters and replicas.
SENTINEL IS-MASTER-DOWN-BY-ADDR|ad||2.8.4||<ip> <#port> <#current-epoch> <runid>|Used by Sentinels to ask each other if a master is down.
SENTINEL MASTER|ad||2.8.4||<master-name>|Shows details about a watched master.
SENTINEL MASTERS|ad||2.8.4|||Lists the watched masters.
SENTINEL MONITOR|ad||2.8.4||<name> <ip> <#port> <#quorum>|Starts to watch a master.
SENTINEL MYID|ad||6.2.0|||Shows the ID of the Sentinel.
SENTINEL PENDING-SCRIPTS|ad||2.8.4|||Lists the scripts that wait or run.
SENTINEL REMOVE|ad||2.8.4||<master-name>|Stops watching a master.
SENTINEL REPLICAS|ad||5.0.0||<master-name>|Lists the replicas of a master.
SENTINEL RESET|ad||2.8.4||<?pattern>|Forgets the state of masters that fit a pattern.
SENTINEL SENTINELS|ad||2.8.4||<master-name>|Lists the other Sentinels of a master.
SENTINEL SET|ad||2.8.4||<master-name> (<option> <value>)+|Changes the settings of a watched master.
SENTINEL SIMULATE-FAILURE|ad||3.2.0||[({CRASH-AFTER-ELECTION¦CRASH-AFTER-PROMOTION¦HELP})+]|Lets the Sentinel crash at a step, for tests.
SENTINEL SLAVES|ad||2.8.0|\`SENTINEL REPLICAS\`|<master-name>|Lists the replicas of a master.
SET|w|string|1.0.0||<!key> <value> [{NX¦XX¦IFEQ <ifeq-value>¦IFNE <ifne-value>¦IFDEQ <ifdeq-digest>¦IFDNE <ifdne-digest>}] [GET] [{EX <#seconds>¦PX <#milliseconds>¦EXAT <@unix-time-seconds>¦PXAT <@unix-time-milliseconds>¦KEEPTTL}]|Writes a value. Replaces an old value of any type.
SETBIT|w|string|2.2.0||<!key> <#bitpos> <#value>|Writes one bit.
SETEX|w|string|2.0.0|\`SET\` with the \`EX\` argument|<!key> <#seconds> <value>|Writes a value with a lifetime in seconds.
SETNX|w|string|1.0.0|\`SET\` with the \`NX\` argument|<!key> <value>|Writes a value if the key does not exist.
SETRANGE|w|string|2.2.0||<!key> <#offset> <value>|Overwrites a part of a text value.
SEXPIRE|w|set|8.12.0||<!key> <#seconds> [{NX¦XX¦GT¦LT}] MEMBERS <#nummembers> (<member>)+|Lets members of a set disappear after a number of seconds.
SEXPIREAT|w|set|8.12.0||<!key> <@unix-time-seconds> [{NX¦XX¦GT¦LT}] MEMBERS <#nummembers> (<member>)+|Lets members of a set disappear at a moment, given in Unix seconds.
SEXPIRETIME|r|set|8.12.0||<!key> MEMBERS <#nummembers> (<member>)+|Shows when members of a set disappear, in Unix seconds.
SFLUSH|wd||8.0.0||(<#slot-start> <#slot-last>)+ [{ASYNC¦SYNC}]|Deletes the keys of ranges of hash slots.
SHUTDOWN|ad||1.0.0||[{NOSAVE¦SAVE}] [NOW] [FORCE] [ABORT]|Stops the server. Saves first, if saving is set up.
SINTER|r|set|1.0.0||(<!key>)+|Shows the members that are in all sets.
SINTERCARD|r|set|7.0.0||<#numkeys> (<!key>)+ [LIMIT <#limit>]|Counts the members that are in all sets.
SINTERSTORE|w|set|1.0.0||<!destination> (<!key>)+|Saves the members that are in all sets.
SISMEMBER|r|set|1.0.0||<!key> <member>|Checks if a member is in a set.
SLAVEOF|ad||1.0.0|\`REPLICAOF\`|{<host> <#port>¦NO ONE}|Makes this server a replica of another one. Its own keys are deleted.
SLOWLOG|||2.2.12|||Shows commands that took long.
SLOWLOG GET|ad||2.2.12||[<#popcount>]|Lists the slow commands.
SLOWLOG HELP|||6.2.0|||Shows help about these commands.
SLOWLOG LEN|ad||2.2.12|||Counts the entries in the list of slow commands.
SLOWLOG RESET|ad||2.2.12|||Empties the list of slow commands.
SMEMBERS|r|set|1.0.0||<!key>|Reads all members of a set.
SMISMEMBER|r|set|6.2.0||<!key> (<member>)+|Checks if several members are in a set.
SMOVE|w|set|1.0.0||<!source> <!destination> <member>|Moves a member from one set to another.
SORT|wd||1.0.0||<!key> [BY <?by-pattern>] [LIMIT <#offset> <#popcount>] [(GET <?get-pattern>)+] [{ASC¦DESC}] [ALPHA] [STORE <!destination>]|Sorts a list, set or sorted set.
SORT_RO|rd||7.0.0||<!key> [BY <?by-pattern>] [LIMIT <#offset> <#popcount>] [(GET <?get-pattern>)+] [{ASC¦DESC}] [ALPHA]|Sorts a list, set or sorted set, and never writes.
SPERSIST|w|set|8.12.0||<!key> MEMBERS <#nummembers> (<member>)+|Removes the lifetime of members of a set, so that they stay.
SPEXPIRE|w|set|8.12.0||<!key> <#milliseconds> [{NX¦XX¦GT¦LT}] MEMBERS <#nummembers> (<member>)+|Lets members of a set disappear after a number of milliseconds.
SPEXPIREAT|w|set|8.12.0||<!key> <@unix-time-milliseconds> [{NX¦XX¦GT¦LT}] MEMBERS <#nummembers> (<member>)+|Lets members of a set disappear at a moment, given in Unix milliseconds.
SPEXPIRETIME|r|set|8.12.0||<!key> MEMBERS <#nummembers> (<member>)+|Shows when members of a set disappear, in Unix milliseconds.
SPOP|w|set|1.0.0||<!key> [<#popcount>]|Takes random members out of a set.
SPTTL|r|set|8.12.0||<!key> MEMBERS <#nummembers> (<member>)+|Shows the remaining lifetime of members of a set in milliseconds.
SPUBLISH|||7.0.0||<shardchannel> <message>|Sends a message to a shard channel of a cluster.
SRANDMEMBER|r|set|1.0.0||<!key> [<#randcount>]|Shows random members of a set. They stay in the set.
SREM|w|set|1.0.0||<!key> (<member>)+|Deletes members of a set.
SSCAN|r|set|2.8.0||<!key> <#cursor> [MATCH <?pattern>] [COUNT <#scancount>]|Reads the members of a set step by step.
SSUBSCRIBE|||7.0.0||(<shardchannel>)+|Receives the messages of shard channels in a cluster.
STRLEN|r|string|2.2.0||<!key>|Shows the length of a value in bytes.
STTL|r|set|8.12.0||<!key> MEMBERS <#nummembers> (<member>)+|Shows the remaining lifetime of members of a set in seconds.
SUBSCRIBE|||2.0.0||(<channel>)+|Receives the messages of channels. The connection then only listens.
SUBSTR|r|string|1.0.0|\`GETRANGE\`|<!key> <#start-range> <#end-range>|Reads a part of a text value.
SUNION|r|set|1.0.0||(<!key>)+|Shows the members that are in at least one of the sets.
SUNIONCARD|r|set|8.10.0||<#numkeys> (<!key>)+ [APPROX] [LIMIT <#limit>]|Counts the members that are in at least one of the sets.
SUNIONSTORE|w|set|1.0.0||<!destination> (<!key>)+|Saves the members that are in at least one of the sets.
SUNSUBSCRIBE|||7.0.0||[(<shardchannel>)+]|Stops listening to shard channels.
SWAPDB|wd||4.0.0||<#dbindex> <#dbindex>|Swaps two databases.
SYNC|ad||1.0.0|||Used by old replicas to receive the data.
TDIGEST.ADD|w|tdigest|2.4.0||<!key> (<%value>)+|Adds measured values to a t-digest, which estimates percentiles.
TDIGEST.BYRANK|r|tdigest|2.4.0||<!key> (<%rank>)+|Estimates the value at a place, counted from the smallest.
TDIGEST.BYREVRANK|r|tdigest|2.4.0||<!key> (<%reverse_rank>)+|Estimates the value at a place, counted from the largest.
TDIGEST.CDF|r|tdigest|2.4.0||<!key> (<%value>)+|Estimates which part of the values is smaller than a value.
TDIGEST.CREATE|w|tdigest|2.4.0||<!key> [COMPRESSION <#compression>]|Creates a t-digest.
TDIGEST.INFO|r|tdigest|2.4.0||<!key>|Shows details about a t-digest.
TDIGEST.MAX|r|tdigest|2.4.0||<!key>|Shows the largest value.
TDIGEST.MERGE|w|tdigest|2.4.0||<!destination-key> <#numkeys> (<!source-key>)+ [COMPRESSION <#compression>] [OVERRIDE]|Puts several t-digests together.
TDIGEST.MIN|r|tdigest|2.4.0||<!key>|Shows the smallest value.
TDIGEST.QUANTILE|r|tdigest|2.4.0||<!key> (<%quantile>)+|Estimates percentiles. \`0.95\` is the value below which 95% lie.
TDIGEST.RANK|r|tdigest|2.4.0||<!key> (<%value>)+|Estimates how many values are smaller than a value.
TDIGEST.RESET|w|tdigest|2.4.0||<!key>|Empties a t-digest.
TDIGEST.REVRANK|r|tdigest|2.4.0||<!key> (<%value>)+|Estimates how many values are larger than a value.
TDIGEST.TRIMMED_MEAN|r|tdigest|2.4.0||<!key> <%low_cut_quantile> <%high_cut_quantile>|Estimates the average without the smallest and largest values.
TIME|||2.6.0|||Shows the time of the server.
TOPK.ADD|w|topk|2.0.0||<!key> (<item>)+|Counts items for a list of the most frequent ones.
TOPK.COUNT|r|topk|2.0.0||<!key> (<item>)+|Estimates how often items were counted.
TOPK.INCRBY|w|topk|2.0.0||<!key> (<item> <#increment>)+|Raises the count of items.
TOPK.INFO|r|topk|2.0.0||<!key>|Shows details about a top-k list.
TOPK.LIST|r|topk|2.0.0||<!key> [WITHCOUNT]|Shows the most frequent items.
TOPK.QUERY|r|topk|2.0.0||<!key> (<item>)+|Checks if items are among the most frequent ones.
TOPK.RESERVE|w|topk|2.0.0||<!key> <#topk> [<#width> <#depth> <%decay>]|Creates a list for the most frequent items.
TOUCH|r||3.2.1||(<!key>)+|Marks keys as just used, and counts those that exist.
TRIMSLOTS|wd||8.4.0||RANGES <#numranges> (<#startslot> <#endslot>)+|Deletes the keys of hash slots.
TS.ADD|w|timeseries|1.0.0||<!key> <timestamp> <%value> [RETENTION <#retentionPeriod>] [ENCODING {COMPRESSED¦UNCOMPRESSED}] [CHUNK_SIZE <#size>] [DUPLICATE_POLICY {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [ON_DUPLICATE {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [IGNORE <#ignoreMaxTimediff> <%ignoreMaxValDiff>] [LABELS [(<label> <labelvalue>)+]]|Adds a measured value to a time series. Creates it if it is missing.
TS.ALTER|w|timeseries|1.0.0||<!key> [RETENTION <#retentionPeriod>] [CHUNK_SIZE <#size>] [DUPLICATE_POLICY {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [IGNORE <#ignoreMaxTimediff> <%ignoreMaxValDiff>] [LABELS [(<label> <labelvalue>)+]]|Changes the settings of a time series.
TS.CREATE|w|timeseries|1.0.0||<!key> [RETENTION <#retentionPeriod>] [ENCODING {COMPRESSED¦UNCOMPRESSED}] [CHUNK_SIZE <#size>] [DUPLICATE_POLICY {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [IGNORE <#ignoreMaxTimediff> <%ignoreMaxValDiff>] [LABELS [(<label> <labelvalue>)+]]|Creates a time series.
TS.CREATERULE|w|timeseries|1.0.0||<!sourceKey> <!destKey> AGGREGATION {avg¦sum¦min¦max¦range¦count¦first¦last¦std.p¦std.s¦var.p¦var.s¦twa¦countnan¦countall} <#bucketDuration> [<#alignTimestamp>]|Lets Redis summarize new values of a time series into another one.
TS.DECRBY|w|timeseries|1.0.0||<!key> <%subtrahend> [TIMESTAMP <timestamp>] [RETENTION <#retentionPeriod>] [ENCODING {COMPRESSED¦UNCOMPRESSED}] [CHUNK_SIZE <#size>] [DUPLICATE_POLICY {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [IGNORE <#ignoreMaxTimediff> <%ignoreMaxValDiff>] [LABELS [(<label> <labelvalue>)+]]|Lowers the last value and saves it as a new one.
TS.DEL|w|timeseries|1.6.0||<!key> <fromtime> <totime>|Deletes the values between two moments.
TS.DELETERULE|w|timeseries|1.0.0||<!sourceKey> <!destKey>|Deletes a rule for summaries.
TS.GET|r|timeseries|1.0.0||<!key> [LATEST]|Reads the newest value of a time series.
TS.INCRBY|w|timeseries|1.0.0||<!key> <%addend> [TIMESTAMP <timestamp>] [RETENTION <#retentionPeriod>] [ENCODING {COMPRESSED¦UNCOMPRESSED}] [CHUNK_SIZE <#size>] [DUPLICATE_POLICY {BLOCK¦FIRST¦LAST¦MIN¦MAX¦SUM}] [IGNORE <#ignoreMaxTimediff> <%ignoreMaxValDiff>] [LABELS [(<label> <labelvalue>)+]]|Raises the last value and saves it as a new one.
TS.INFO|r|timeseries|1.0.0||<!key> [DEBUG]|Shows details about a time series.
TS.MADD|w|timeseries|1.0.0||(<!key> <timestamp> <%value>)+|Adds values to several time series.
TS.MGET|r|timeseries|1.0.0||[LATEST] [{WITHLABELS¦SELECTED_LABELS (<label>)+}] FILTER (<filterExpr>)+|Reads the newest values of all time series that fit a filter.
TS.MRANGE|r|timeseries|1.0.0||<fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [{WITHLABELS¦SELECTED_LABELS (<label>)+}] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {mid¦start¦end¦+¦-¦~}] [EMPTY]] FILTER (<filterExpr>)+ [GROUPBY <label> REDUCE {avg¦sum¦min¦max¦range¦count¦first¦last¦std.p¦std.s¦var.p¦var.s¦twa¦countnan¦countall}] [EXCLUDEEMPTY]|Reads a range of time from all time series that fit a filter.
TS.MREVRANGE|r|timeseries|1.4.0||<fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [{WITHLABELS¦SELECTED_LABELS (<label>)+}] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {mid¦start¦end¦+¦-¦~}] [EMPTY]] FILTER (<filterExpr>)+ [GROUPBY <label> REDUCE {avg¦sum¦min¦max¦range¦count¦first¦last¦std.p¦std.s¦var.p¦var.s¦twa¦countnan¦countall}] [EXCLUDEEMPTY]|Reads a range of time from all time series that fit a filter, the newest first.
TS.NRANGE|r|timeseries|8.10.0||<#numkeys> (<!key>)+ <fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {start¦-¦end¦+¦mid¦~}] [EMPTY]]|Reads a range of time from several time series, side by side.
TS.NREVRANGE|r|timeseries|8.10.0||<#numkeys> (<!key>)+ <fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {start¦-¦end¦+¦mid¦~}] [EMPTY]]|Reads a range of time from several time series, side by side, the newest first.
TS.QUERYINDEX|r|timeseries|1.0.0||(<filterExpr>)+|Lists the time series that fit a filter.
TS.QUERYLABELS|r|timeseries|8.10.0||{LABELS¦VALUES <label>} [FILTER (<filterExpr>)+]|Lists labels, or the values of a label.
TS.RANGE|r|timeseries|1.0.0||<!key> <fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {start¦-¦end¦+¦mid¦~}] [EMPTY]]|Reads a range of time.
TS.READ|r|timeseries|8.10.0||<!key> <timestamp> [BLOCK <#milliseconds-block> <#min_count>] [MAX_COUNT <#max_count>]|Reads the values from a moment on, and can wait for new ones.
TS.REVRANGE|r|timeseries|1.4.0||<!key> <fromtime> <totime> [LATEST] [FILTER_BY_TS (<#ts>)+] [FILTER_BY_VALUE <%min> <%max>] [COUNT <#count>] [ALIGN <align>] [AGGREGATION <aggregators> <#bucketDuration> [BUCKETTIMESTAMP {start¦-¦end¦+¦mid¦~}] [EMPTY]]|Reads a range of time, the newest first.
TTL|r||1.0.0||<!key>|Shows the remaining lifetime of a key in seconds. \`-1\` means that it stays, \`-2\` that it does not exist.
TYPE|r||1.0.0||<!key>|Shows the type of a key.
UNLINK|w||4.0.0||(<!key>)+|Deletes keys, and frees their memory in the background.
UNSUBSCRIBE|||2.0.0||[(<channel>)+]|Stops listening to channels.
UNWATCH|||2.2.0|||Forgets the keys of \`WATCH\`.
VADD|w|vectorset|8.0.0||<!key> [REDUCE <#dim>] {FP32 <vector>¦VALUES <#numvalues> (<%component>)+} <element> [CAS] [{NOQUANT¦BIN¦Q8}] [EF <#build-exploration-factor>] [SETATTR <attributes>] [M <#numlinks>]|Adds an element with its vector to a vector set.
VCARD|r|vectorset|8.0.0||<!key>|Counts the elements of a vector set.
VDIM|r|vectorset|8.0.0||<!key>|Shows how many numbers each vector has.
VEMB|r|vectorset|8.0.0||<!key> <element> [RAW]|Reads the vector of an element.
VGETATTR|r|vectorset|8.0.0||<!key> <element>|Reads the JSON attributes of an element.
VINFO|r|vectorset|8.0.0||<!key>|Shows details about a vector set.
VISMEMBER|r|vectorset|8.2.0||<!key> <element>|Checks if an element is in a vector set.
VLINKS|r|vectorset|8.0.0||<!key> <element> [WITHSCORES]|Shows the neighbours of an element in the graph.
VRANDMEMBER|r|vectorset|8.0.0||<!key> [<#randcount>]|Shows random elements of a vector set.
VRANGE|r|vectorset|8.4.0||<!key> <start> <end> [<#count>]|Lists elements in an alphabetical range.
VREM|w|vectorset|8.0.0||<!key> <element>|Deletes an element of a vector set.
VSETATTR|w|vectorset|8.0.0||<!key> <element> <json>|Writes the JSON attributes of an element. An empty text deletes them.
VSIM|r|vectorset|8.0.0||<!key> {ELE <element>¦FP32 <vector>¦VALUES <#numvalues> (<%component>)+} [WITHSCORES] [WITHATTRIBS] [COUNT <#count>] [EPSILON <%max_distance>] [EF <#search-exploration-factor>] [FILTER <expression>] [FILTER-EF <#max-filtering-effort>] [TRUTH] [NOTHREAD]|Finds the most similar elements.
WAIT|b||3.0.0||<#numreplicas> <#timeout-ms>|Waits until replicas have received the writes of this connection.
WAITAOF|b||7.2.0||<#numlocal> <#numreplicas> <#timeout-ms>|Waits until the writes of this connection are on disk.
WATCH|||2.2.0||(<!key>)+|Lets the next transaction fail if one of these keys changes before \`EXEC\`.
XACK|w|stream|5.0.0||<!key> <group> (<id>)+|Confirms that a group has processed messages.
XACKDEL|w|stream|8.2.0||<!key> <group> [{KEEPREF¦DELREF¦ACKED}] IDS <#numids> (<id>)+|Confirms messages and deletes them.
XADD|w|stream|5.0.0||<!key> [NOMKSTREAM] [{KEEPREF¦DELREF¦ACKED}] [{IDMPAUTO <pid>¦IDMP <pid> <iid>}] [{MAXLEN¦MINID} [{=¦~}] <threshold> [LIMIT <#popcount>]] {*¦<id>} (<field> <value>)+|Adds a message to a stream.
XAUTOCLAIM|w|stream|6.2.0||<!key> <group> <consumer> <#min-idle-time> <idstart> [COUNT <#popcount>] [JUSTID]|Takes over messages that another consumer has not confirmed for a while.
XCFGSET|w|stream|8.6.0||<!key> [IDMP-DURATION <#idmp-duration>] [IDMP-MAXSIZE <#idmp-maxsize>]|Changes how a stream recognizes messages that were sent twice.
XCLAIM|w|stream|5.0.0||<!key> <group> <consumer> <#min-idle-time> (<id>)+ [IDLE <#ms>] [TIME <@unix-time-milliseconds>] [RETRYCOUNT <#count>] [FORCE] [JUSTID] [LASTID <lastid>]|Takes over certain messages of another consumer.
XDEL|w|stream|5.0.0||<!key> (<id>)+|Deletes messages of a stream.
XDELEX|w|stream|8.2.0||<!key> [{KEEPREF¦DELREF¦ACKED}] IDS <#numids> (<id>)+|Deletes messages of a stream, and sets what happens to entries in groups.
XGROUP||stream|5.0.0|||Manages the groups of consumers of a stream.
XGROUP CREATE|w|stream|5.0.0||<!key> <group> {<id>¦$} [MKSTREAM] [ENTRIESREAD <#entriesread>]|Creates a group of consumers.
XGROUP CREATECONSUMER|w|stream|6.2.0||<!key> <group> <consumer>|Adds a consumer to a group.
XGROUP DELCONSUMER|w|stream|5.0.0||<!key> <group> <consumer>|Deletes a consumer. Its messages that are not confirmed are lost for the group.
XGROUP DESTROY|w|stream|5.0.0||<!key> <group>|Deletes a group.
XGROUP HELP||stream|5.0.0|||Shows help about these commands.
XGROUP SETID|w|stream|5.0.0||<!key> <group> {<id>¦$} [ENTRIESREAD <#entriesread>]|Sets after which message a group continues.
XIDMPRECORD|w|stream|8.6.2||<!key> <pid> <iid> <stream-id>|Used internally to save the sender of a message.
XINFO||stream|5.0.0|||Shows details about streams.
XINFO CONSUMERS|r|stream|5.0.0||<!key> <group>|Lists the consumers of a group.
XINFO GROUPS|r|stream|5.0.0||<!key>|Lists the groups of a stream.
XINFO HELP||stream|5.0.0|||Shows help about these commands.
XINFO STREAM|r|stream|5.0.0||<!key> [FULL [COUNT <#popcount>]]|Shows details about a stream.
XLEN|r|stream|5.0.0||<!key>|Counts the messages of a stream.
XNACK|w|stream|8.8.0||<!key> <group> {SILENT¦FAIL¦FATAL} IDS <#numids> (<id>)+ [RETRYCOUNT <#count>] [FORCE]|Gives messages back to the group without confirming them.
XPENDING|r|stream|5.0.0||<!key> <group> [IDLE <#min-idle-time>] [<idmin> <idmax> <#popcount> [<consumer>]]|Shows messages that were delivered but not confirmed.
XRANGE|r|stream|5.0.0||<!key> <idmin> <idmax> [COUNT <#popcount>]|Reads messages between two IDs.
XREAD|rb|stream|5.0.0||[COUNT <#popcount>] [MAXCOUNT <#maxcount>] [MAXSIZE <#maxsize>] [BLOCK <#milliseconds-block>] STREAMS (<!key>)+ (<idread>)+|Reads new messages of streams.
XREADGROUP|wb|stream|5.0.0||GROUP <group> <consumer> [COUNT <#popcount>] [MAXCOUNT <#maxcount>] [MAXSIZE <#maxsize>] [BLOCK <#milliseconds-block>] [CLAIM <#min-idle-time>] [NOACK] STREAMS (<!key>)+ (<idgroup>)+|Reads messages as a consumer of a group.
XREVRANGE|r|stream|5.0.0||<!key> <idmax> <idmin> [COUNT <#popcount>]|Reads messages between two IDs, the newest first.
XSETID|w|stream|5.0.0||<!key> <last-id> [ENTRIESADDED <#entries-added>] [MAXDELETEDID <max-deleted-id>]|Used internally to set the last ID of a stream.
XTRIM|w|stream|5.0.0||<!key> {MAXLEN¦MINID} [{=¦~}] <threshold> [LIMIT <#popcount>] [{KEEPREF¦DELREF¦ACKED}]|Deletes the oldest messages of a stream.
ZADD|w|zset|1.2.0||<!key> [{NX¦XX}] [{GT¦LT}] [CH] [INCR] (<%score> <member>)+|Adds members with scores to a sorted set, or changes their scores.
ZCARD|r|zset|1.2.0||<!key>|Counts the members of a sorted set.
ZCOUNT|r|zset|2.0.0||<!key> <scoremin> <scoremax>|Counts the members with a score in a range.
ZDIFF|r|zset|6.2.0||<#numkeys> (<!key>)+ [WITHSCORES]|Shows the members of the first sorted set that are in none of the others.
ZDIFFSTORE|w|zset|6.2.0||<!destination> <#numkeys> (<!key>)+|Saves the members of the first sorted set that are in none of the others.
ZINCRBY|w|zset|1.2.0||<!key> <%increment> <member>|Adds a number to the score of a member.
ZINTER|r|zset|6.2.0||<#numkeys> (<!key>)+ [WEIGHTS (<#weight>)+] [AGGREGATE {SUM¦MIN¦MAX¦COUNT}] [WITHSCORES]|Shows the members that are in all sorted sets.
ZINTERCARD|r|zset|7.0.0||<#numkeys> (<!key>)+ [LIMIT <#limit>]|Counts the members that are in all sorted sets.
ZINTERSTORE|w|zset|2.0.0||<!destination> <#numkeys> (<!key>)+ [WEIGHTS (<#weight>)+] [AGGREGATE {SUM¦MIN¦MAX¦COUNT}]|Saves the members that are in all sorted sets.
ZLEXCOUNT|r|zset|2.8.9||<!key> <lexmin> <lexmax>|Counts the members in an alphabetical range.
ZMOVE|w|zset|8.12.0||<!source> <!destination> {MIN¦MAX¦BYSCORE <scoremin> <scoremax>} [COUNT <#popcount>]|Moves members with the lowest or highest scores, or a range of scores, to another sorted set.
ZMOVEMEMBER|w|zset|8.12.0||<!source> <!destination> [{NX¦XX}] MEMBERS <#num-members> (<member>)+|Moves certain members to another sorted set.
ZMPOP|w|zset|7.0.0||<#numkeys> (<!key>)+ {MIN¦MAX} [COUNT <#popcount>]|Takes members with the lowest or highest scores from the first sorted set that is not empty.
ZMSCORE|r|zset|6.2.0||<!key> (<member>)+|Shows the scores of several members.
ZPOPMAX|w|zset|5.0.0||<!key> [<#popcount>]|Takes the members with the highest scores.
ZPOPMIN|w|zset|5.0.0||<!key> [<#popcount>]|Takes the members with the lowest scores.
ZRANDMEMBER|r|zset|6.2.0||<!key> [<#randcount> [WITHSCORES]]|Shows random members of a sorted set.
ZRANGE|r|zset|1.2.0||<!key> <zstart> <zstop> [{BYSCORE¦BYLEX}] [REV] [LIMIT <#offset> <#popcount>] [WITHSCORES]|Reads a range of a sorted set, from the lowest score.
ZRANGEBYLEX|r|zset|2.8.9|\`ZRANGE\` with the \`BYLEX\` argument|<!key> <lexmin> <lexmax> [LIMIT <#offset> <#popcount>]|Reads members in an alphabetical range.
ZRANGEBYSCORE|r|zset|1.0.5|\`ZRANGE\` with the \`BYSCORE\` argument|<!key> <scoremin> <scoremax> [WITHSCORES] [LIMIT <#offset> <#popcount>]|Reads members with a score in a range.
ZRANGESTORE|w|zset|6.2.0||<!dst> <!src> <zstart> <zstop> [{BYSCORE¦BYLEX}] [REV] [LIMIT <#offset> <#popcount>]|Saves a range of a sorted set in another key.
ZRANK|r|zset|2.0.0||<!key> <member> [WITHSCORE]|Shows the place of a member, counted from the lowest score. The first place is 0.
ZREM|w|zset|1.2.0||<!key> (<member>)+|Deletes members of a sorted set.
ZREMRANGEBYLEX|w|zset|2.8.9||<!key> <lexmin> <lexmax>|Deletes members in an alphabetical range.
ZREMRANGEBYRANK|w|zset|2.0.0||<!key> <#start-range> <#end-range>|Deletes members by their place.
ZREMRANGEBYSCORE|w|zset|1.2.0||<!key> <scoremin> <scoremax>|Deletes members with a score in a range.
ZREVRANGE|r|zset|1.2.0|\`ZRANGE\` with the \`REV\` argument|<!key> <#start-range> <#end-range> [WITHSCORES]|Reads a range of a sorted set, from the highest score.
ZREVRANGEBYLEX|r|zset|2.8.9|\`ZRANGE\` with the \`REV\` and \`BYLEX\` arguments|<!key> <lexmax> <lexmin> [LIMIT <#offset> <#popcount>]|Reads members in an alphabetical range backwards.
ZREVRANGEBYSCORE|r|zset|2.2.0|\`ZRANGE\` with the \`REV\` and \`BYSCORE\` arguments|<!key> <scoremax> <scoremin> [WITHSCORES] [LIMIT <#offset> <#popcount>]|Reads members with a score in a range, from the highest score.
ZREVRANK|r|zset|2.0.0||<!key> <member> [WITHSCORE]|Shows the place of a member, counted from the highest score. The first place is 0.
ZSCAN|r|zset|2.8.0||<!key> <#cursor> [MATCH <?pattern>] [COUNT <#scancount>]|Reads the members of a sorted set step by step.
ZSCORE|r|zset|1.2.0||<!key> <member>|Shows the score of a member.
ZUNION|r|zset|6.2.0||<#numkeys> (<!key>)+ [WEIGHTS (<#weight>)+] [AGGREGATE {SUM¦MIN¦MAX¦COUNT}] [WITHSCORES]|Shows the members that are in at least one of the sorted sets.
ZUNIONSTORE|w|zset|2.0.0||<!destination> <#numkeys> (<!key>)+ [WEIGHTS (<#weight>)+] [AGGREGATE {SUM¦MIN¦MAX¦COUNT}]|Saves the members that are in at least one of the sorted sets.`.split('\n').map((l): [string, RedisCommand] => { const [name, flags, type, since, old, syntax, text] = l.split('|'); return [name, { name, flags, type, since, old, syntax: syntax.replace(/¦/g, '|'), text }]; }));
/** Meaning of the arguments by their name in the grammar. */
export const ARGS = pairs(`destKey|Time series for the result.
destination|Key for the result.
destination-key|Key for the result.
destkey|Key for the result.
dst|Key for the result.
key|Key.
key1|First key.
key2|Second key.
keys|Key.
newkey|New name of the key.
source|Key from which it takes.
source-key|Key from which it takes.
sourceKey|Time series from which it takes.
sourcekey|Key from which it takes.
src|Key from which it takes.
storedistkey|Key for the result, with the distances.
storekey|Key for the result.
alignTimestamp|Moment to which the time spans are aligned.
batch_size_value|Size of a batch.
bit|Bit to look for: \`0\` or \`1\`.
bits|Length of the password in bits. The default is 256.
bucketDuration|Length of each time span in milliseconds.
bucketsize|Number of items in each bucket.
build-exploration-factor|Effort while adding. Higher is more exact, but slower.
capacity|How many items are expected.
client-id|Number of a connection, from \`CLIENT LIST\`.
cluster-bus-port|Port for the connection between nodes.
compression|How exact it is. Higher needs more memory. The default is 100.
config-epoch|Version number of the configuration.
count|Number.
current-epoch|Version number of the configuration.
cursor|Where to continue. Start with \`0\`, then use the number from the last answer, until it is \`0\` again.
cursor_id|Number of the cursor, from the last answer.
db|Number of the database.
decrement|Number to subtract.
depth|Number of rows. More rows make mistakes less likely.
destination-db|Number of the target database.
dialect|Version of the query language.
dim|Number of dimensions to which vectors are reduced.
distance|How many letters can be different, from 1 to 4.
ef_runtime|Effort of the search. Higher is more exact, but slower.
end|End.
end-slot|Last hash slot.
endslot|Last hash slot.
entries-added|Number of messages that were ever added.
entriesread|Number of messages that the group has read.
exactly|Exact number of elements. If there are fewer, none moves.
expansion|How many times larger each new part is when it is full.
fragsize|Length of each part in words.
frequency|How often the key was used.
idle_time|How long the cursor stays without use, in milliseconds.
idmp-duration|How long senders are remembered, in seconds.
idmp-maxsize|How many messages of each sender are remembered.
ignoreMaxTimediff|Largest difference in time, in milliseconds.
increment|Number to add.
index|Position. The first is 0, and \`-1\` is the last.
integer|Number to add.
iterator|Where to continue. Start with \`0\`.
k|Number of results.
limit|Largest number of results.
max|Highest value.
max-filtering-effort|How many elements it checks for the filter.
max_count|Largest number of values.
maxage|Age in seconds.
maxcount|Largest number of messages over all streams.
maxiterations|How often items are moved to find a free place.
maxsize|Largest size of the answer in bytes.
milliseconds|Time in milliseconds.
min-idle-time|Only messages that were not confirmed for this many milliseconds.
min-match-len|Shortest length.
min_count|Number of values for which it waits.
ms|Time in milliseconds.
nargs|Number of the arguments that follow.
nproperties|Number of the fields that follow.
num|Number of results.
num-matches|Number of positions. \`0\` shows all.
num-members|Number of the members that follow.
numKeys|Number of the keys that follow.
num_fields|Number of the fields that follow.
numfields|Number of the fields that follow.
numids|Number of the IDs that follow.
numkeys|Number of the keys that follow.
numlinks|Number of neighbours of each element. The default is 16.
numlocal|\`1\` waits for the disk of this server, \`0\` does not.
nummembers|Number of the members that follow.
numranges|Number of the ranges that follow.
numreplicas|Number of replicas.
offset|Number to skip.
port|Port.
protover|Version of the protocol: \`2\` or \`3\`.
quorum|How many Sentinels must agree that the master is down.
rank|Place, counted from 0.
ratio|Checks only one of this many keys.
read_size|Results for each step.
retentionPeriod|How long values are kept, in milliseconds. \`0\` means for ever.
search-exploration-factor|Effort of the search. Higher is more exact, but slower.
seconds|Time in seconds.
size|Size.
slop|How many other words can be between the words of the query.
slot|Hash slot, from 0 to 16383.
slot-last|Last hash slot.
slot-start|First hash slot.
start|Start.
start-slot|First hash slot.
startslot|First hash slot.
topk|How many of the most frequent items to keep.
ts|Moment in Unix milliseconds.
ttl|Lifetime in milliseconds. \`0\` means for ever.
value|Value.
version|Number.
weight|Factor by which the scores of a key are multiplied.
width|Width.
window|How many results it takes into account.
addend|Number to add.
alpha|Weight of the text search.
beta|Weight of the vector search.
constant|Constant of the formula.
decay|How quickly the count of rare items falls, between 0 and 1.
default_score|Weight of each document, from 0 to 1.
epsilon|How far beyond the radius it looks.
error|Largest part of mistakes, for example \`0.01\` for 1%.
error_rate|Largest part of wrong \`1\` answers, for example \`0.01\` for 1%.
float|Number to add.
height|Height.
high_cut_quantile|Leaves out the values above this part.
ignoreMaxValDiff|Largest difference of the value.
lat|Latitude.
latitude|Latitude, from about -85 to 85.
lon|Longitude.
longitude|Longitude, from -180 to 180.
low_cut_quantile|Leaves out the values below this part.
max_distance|Largest distance, from 0 to 1.
min|Lowest value.
number|Number.
probability|How likely a larger mistake is.
quantile|Part from 0 to 1.
radius|Radius.
reverse_rank|Place, counted from the largest value.
score|Score.
shard_k_ratio|Part of the results that each shard sends.
subtrahend|Number to subtract.
by-pattern|Pattern for the keys by whose values it sorts. \`*\` stands for the element.
get-pattern|Pattern for the keys whose values it shows. \`*\` stands for the element, \`#\` is the element itself.
pattern|Pattern.
unix-time-milliseconds|Moment in Unix milliseconds.
unix-time-seconds|Moment in Unix seconds.
addr|Address and port of the client.
aggregators|How the values are summarized, such as \`avg\`, \`sum\`, \`min\`, \`max\` or \`count\`.
alias|Second name.
align|Moment to which the time spans are aligned.
arg|Argument.
args|Argument for the module.
attributes|Attributes as JSON.
auth|Password.
category|Group of commands.
channel|Channel.
clientname|Name of the connection.
close|Text after a hit.
command|Command.
connection-name|Name of the connection. Spaces are not allowed.
consumer|Name of the consumer.
data|Binary data from the matching \`SCANDUMP\`.
default_lang|Language of the documents.
dict|Name of the dictionary.
dictionary|Name of the dictionary.
element|Element.
encoding|Type of the number, such as \`u8\` (8 bits, not negative) or \`i16\` (16 bits with sign).
event|Name of the event.
expander|Name of the extension for the query.
expression|Condition for the attributes, for example \`.year > 2000\`.
field|Field.
field_name|Field. For JSON, a path such as \`$.name\`.
fieldset-name|Name of the set of fields.
filterExpr|Condition for the labels, for example \`city=Berlin\`.
filter_expression|Condition.
format|Format of the result.
function|Name of the function.
function-code|Code of the library. It begins with \`#!lua name=...\`.
geo_field|Field with a place.
group|Name of the group.
host|Computer.
id|ID of the message: milliseconds, \`-\`, and a number.
identifier|Field.
ifdeq-digest|Checksum from \`DIGEST\`.
ifdne-digest|Checksum from \`DIGEST\`.
ifeq-value|Value to compare.
ifne-value|Value to compare.
iid|ID that the sender gave to the message.
indent|Text for each level of indentation.
ip|Address.
item|Item.
json|Value as JSON. Texts need double quotes inside.
json-string|Text as JSON, with double quotes inside.
json-value|Value as JSON.
label|Label.
laddr|Address and port of the server.
lang_attribute|Field with the language.
language|Language.
last-id|ID of the last message.
lastid|ID of the last delivered message.
libname|Name of the library.
library-name|Name of the library.
library-name-pattern|Pattern for the names of libraries.
libver|Version of the library.
lowerbound|Lowest result.
master-name|Name of the master, as in \`sentinel monitor\`.
max-deleted-id|Highest ID that was deleted.
member|Member.
member1|First place.
member2|Second place.
message|Text.
metric|Value by which it sorts: \`KEY-COUNT\`, \`CPU-USEC\`, \`MEMORY-BYTES\`, \`NETWORK-BYTES-IN\` or \`NETWORK-BYTES-OUT\`.
module-name|Name of the module.
name|Name.
newline|Text at the end of each line.
node-id|ID of the node, from \`CLUSTER NODES\`.
nodename|Name of the master.
numeric_field|Field with numbers.
old-format|Address and port of the client.
open|Text before a hit.
option|Name of the setting.
parameter|Name of the setting.
password|Password.
path|Path.
payload|Extra data.
payload_attribute|Field with extra data.
pid|ID of the sender.
pivot|Element that is already in the list.
prefix|Beginning of the keys.
property|Field, with \`@\` before it.
query|Query.
replicationid|ID of the replication, or \`?\`.
rerank|Sorts the hits again: \`yes\` or \`no\`.
rule|Rule.
runid|ID of the Sentinel, or \`*\`.
score_attribute|Field with the weight.
scorer|Formula for the order of the results.
script|Lua script.
section|Part of the information, such as \`memory\`, \`clients\`, \`replication\` or \`stats\`.
separator|Text between the parts.
serialized-value|Binary data from \`DUMP\`.
sha1|SHA1 number of the script, from \`SCRIPT LOAD\`.
shardchannel|Shard channel.
sortby|Field by which it sorts.
space|Text after each \`:\`.
stopword|Word that the search ignores.
string|Text.
subcommand|Action.
synonym_group_id|Name of the group of words.
task-id|ID of the move.
term|Word.
terms|Word.
threshold|Limit.
timestamp|Moment in Unix milliseconds. \`*\` means now.
type|Type: \`string\`, \`list\`, \`set\`, \`zset\`, \`hash\` or \`stream\`.
upperbound|Highest result.
username|User name.
vector|Vector.
yield_score_as|Name for the score.
milliseconds-block|How long it waits, in milliseconds. \`0\` waits for ever.
timeout-block|How long it waits, in seconds. \`0\` waits for ever.
timeout-ms|Longest time in milliseconds.
lexmin|Start: \`[a\` with \`a\`, \`(a\` without it, \`-\` for the very first.
lexmax|End: \`[z\` with \`z\`, \`(z\` without it, \`+\` for the very last.
scoremin|Lowest score. \`(5\` means more than 5, and \`-inf\` is the lowest possible.
scoremax|Highest score. \`(5\` means less than 5, and \`+inf\` is the highest possible.
idmin|First ID. \`-\` is the very first, and \`(\` before an ID leaves it out.
idmax|Last ID. \`+\` is the very last, and \`(\` before an ID leaves it out.
idread|ID after which it reads. \`$\` means only new messages.
idgroup|\`>\` gives messages that no consumer has yet. An ID gives messages of this consumer that are not confirmed.
idstart|ID from which it starts.
offset-bits|Position of the bit. \`#1\` means: 1 times the width of the type.
bitpos|Position of the bit, counted from 0.
start-range|Start. The first is 0, and \`-1\` is the last.
end-range|End. It is included, and \`-1\` is the last.
dbindex|Number of the database, usually from 0 to 15.
lremcount|How many: positive from the front, negative from the end, \`0\` all.
randcount|How many. With a negative number, the same can come several times.
scancount|About how many keys it checks in each step. The default is 10.
popcount|How many at most.
lposrank|Which hit comes first. Negative numbers count from the end.
maxlen|Compares only this many elements.
fromtime|Start of the time in Unix milliseconds. \`-\` is the first value.
totime|End of the time in Unix milliseconds. \`+\` is the last value.
modargs|Argument for the module.
memsamples|How many elements it checks. \`0\` checks all.
stream-id|ID of the message.
indexname|Name of the index.
condition|Condition, for example \`@age > 18\`.
algorithm|How it searches: \`HNSW\` is fast, \`FLAT\` is exact, \`SVS-VAMANA\` needs less memory.
vector-setting|Setting of the vector, such as \`TYPE\`, \`DIM\` or \`DISTANCE_METRIC\`.
fieldweight|Weight of the field. The default is 1.
phonetic|Also finds words that sound alike, for example \`dm:en\` for English.
numvalues|Number of the values that follow.
component|Number of the vector.
labelvalue|Value of the label.
zstart|Start.
zstop|End.`);
/** Meaning of the fixed words, also with the command before them. */
export const TOKENS = pairs(`NX|Only if it does not exist yet.
XX|Only if it exists already.
EXPIRE NX|Only if there is no lifetime yet.
EXPIRE XX|Only if there is a lifetime already.
EXPIRE GT|Only if the new lifetime is longer.
EXPIRE LT|Only if the new lifetime is shorter.
ZADD NX|Only adds new members. Never changes scores.
ZADD XX|Only changes scores. Never adds members.
ZADD GT|Changes a score only if the new one is higher.
ZADD LT|Changes a score only if the new one is lower.
ZADD CH|Counts changed members in the answer too, not only new ones.
ZADD INCR|Adds the number to the score instead of replacing it. Allows only one member.
GEOADD CH|Counts changed places in the answer too, not only new ones.
GEOADD NX|Only adds new places. Never moves places.
GEOADD XX|Only moves places. Never adds new ones.
GT|Only if the new value is larger.
LT|Only if the new value is smaller.
EX|Lifetime in seconds.
PX|Lifetime in milliseconds.
EXAT|Disappears at this moment, in Unix seconds.
PXAT|Disappears at this moment, in Unix milliseconds.
KEEPTTL|Keeps the lifetime that is already set.
PERSIST|Removes the lifetime.
ENX|Sets the lifetime only if there is none yet.
GET|Shows a value.
SET GET|Shows the old value too.
SORT GET|Shows the values of other keys instead of the elements.
SORT_RO GET|Shows the values of other keys instead of the elements.
BITFIELD GET|Reads a number.
BITFIELD_RO GET|Reads a number.
IFEQ|Only if the value is equal to this.
IFNE|Only if the value is different from this.
IFDEQ|Only if the checksum of the value is equal to this.
IFDNE|Only if the checksum of the value is different from this.
MATCH|Only names that fit the pattern.
ARGREP MATCH|Only values that contain this text.
AROP MATCH|Counts the values equal to this.
COUNT|Largest number.
TYPE|Only this type.
LIMIT|Limits the results.
XADD LIMIT|Deletes at most this many messages in one step. Only with \`~\`.
XTRIM LIMIT|Deletes at most this many messages in one step. Only with \`~\`.
ASC|From small to large.
DESC|From large to small.
ALPHA|Sorts as text instead of numbers.
BY|Sorts by the values of other keys.
STORE|Saves the result in this key.
STOREDIST|Saves the distances as scores.
ASYNC|Frees the memory in the background.
SYNC|Waits until everything is deleted.
SCRIPT DEBUG SYNC|Debugs directly on the server. Changes stay.
SCRIPT DEBUG YES|Debugs in a copy. Changes are dropped.
SCRIPT DEBUG NO|Turns the debugger off.
REPLACE|Replaces what already exists.
COPY|Keeps the key in the source too.
KEYS|Keys to move. The key before must be \`""\`.
""|Empty, because the keys come after \`KEYS\`.
AUTH|Password of the target.
HELLO AUTH|User name and password.
AUTH2|User name and password of the target.
DB|Database for the copy.
ABSTTL|The lifetime is a moment in Unix milliseconds.
IDLETIME|Seconds since the last use.
FREQ|How often the key was used.
WITHSCORES|Shows the scores too.
WITHSCORE|Shows the score too.
WITHVALUES|Shows the values too.
WITHCOORD|Shows longitude and latitude too.
WITHDIST|Shows the distance too.
WITHHASH|Shows the internal number of the place too.
ANY|Stops as soon as enough places are found, which need not be the nearest.
WEIGHTS|Factors for the scores of each key.
AGGREGATE|How scores of the same member are combined.
SUM|Sum.
MIN|Smallest value.
MAX|Largest value.
BZMOVE MIN|Lowest scores first.
BZMOVE MAX|Highest scores first.
BZMPOP MIN|Lowest scores first.
BZMPOP MAX|Highest scores first.
ZMPOP MIN|Lowest scores first.
ZMPOP MAX|Highest scores first.
ZMOVE MIN|Lowest scores first.
ZMOVE MAX|Highest scores first.
ZINTER COUNT|Number of the keys that have the member.
ZINTERSTORE COUNT|Number of the keys that have the member.
ZUNION COUNT|Number of the keys that have the member.
ZUNIONSTORE COUNT|Number of the keys that have the member.
BYSCORE|The range is a range of scores.
BYLEX|The range is alphabetical. All members must have the same score.
REV|Backwards, from the highest.
MEMBERS|The members, after their number.
FIELDS|The fields, after their number.
NOVALUES|Shows only the names of the fields.
FNX|Only if none of the fields exists.
FXX|Only if all fields exist.
MNX|Only if none of the members exists.
MXX|Only if all members exist.
LEFT|Front of the list.
RIGHT|End of the list.
BEFORE|Before the element.
AFTER|After the element.
RANK|Which hit comes first.
LPOS MAXLEN|How many elements it compares.
LPOS COUNT|How many hits it shows. \`0\` shows all.
SCAN COUNT|About how many keys it checks in each step.
HSCAN COUNT|About how many fields it checks in each step.
SSCAN COUNT|About how many members it checks in each step.
ZSCAN COUNT|About how many members it checks in each step.
EXACTLY|Moves exactly this many, or none.
OBO|One after another, so their order is reversed if both ends are the same.
BULK|As a block, so their order stays.
APPROX|Estimates the number, which is faster.
STREAMS|The streams, and after them an ID for each one.
BLOCK|Waits for new messages.
TS.READ BLOCK|Waits for new values.
MAXCOUNT|Largest number of messages over all streams.
MAXSIZE|Largest size of the answer in bytes.
GROUP|Group and consumer.
CLAIM|Also takes over messages that were not confirmed for this long.
NOACK|Messages count as confirmed at once. They are lost if the consumer fails.
NOMKSTREAM|Does not create the stream if it is missing.
MAXLEN|Keeps only the newest messages, by number.
MINID|Deletes messages that are older than an ID.
=|Exactly.
~|About. This is much faster.
*|Redis makes the ID from the time.
$|Only messages that come from now on.
MKSTREAM|Creates the stream if it is missing.
ENTRIESREAD|How many messages the group has read.
KEEPREF|Leaves entries about the messages in the groups.
DELREF|Also deletes entries about the messages in all groups.
ACKED|Deletes only messages that all groups have confirmed.
IDMPAUTO|Drops messages with the same content from this sender.
IDMP|Drops messages that this sender has already sent with the same ID.
IDMP-DURATION|How long senders are remembered.
IDMP-MAXSIZE|How many messages of each sender are remembered.
IDS|The IDs, after their number.
JUSTID|Shows only the IDs, not the messages.
IDLE|Sets the time since the last delivery.
XPENDING IDLE|Only messages that were not confirmed for this long.
TIME|Sets the moment of the last delivery.
RETRYCOUNT|Sets how often the message was delivered.
XCLAIM FORCE|Also takes messages that no consumer had.
XNACK FORCE|Also for messages that no consumer had.
LASTID|Sets the last delivered ID of the group.
SILENT|Does not count as a failed try.
XNACK FAIL|Counts as a failed try.
FATAL|Marks the message as one that can never be processed.
FULL|Shows all details.
XSETID ENTRIESADDED|Number of messages that were ever added.
MAXDELETEDID|Highest ID that was deleted.
SAVE|Saves before it stops, even if saving is turned off.
NOSAVE|Stops without saving. New data can be lost.
NOW|Does not wait for replicas.
SHUTDOWN FORCE|Stops even if saving fails.
SHUTDOWN ABORT|Cancels a stop that is waiting.
SCHEDULE|Waits if the append-only file is being written now.
TO|The replica that takes over.
FAILOVER FORCE|Takes over after the time limit, even if the replica is behind.
FAILOVER ABORT|Cancels a change that is running.
FAILOVER TIMEOUT|How long it waits for the replica.
CLUSTER FAILOVER FORCE|Without waiting for the master, for example if it is down.
TAKEOVER|Without asking the other nodes. Only for emergencies.
HARD|Also makes a new ID and sets all version numbers to 0.
SOFT|Keeps the ID of the node. This is the default.
IMPORTING|The slot comes from another node.
MIGRATING|The slot goes to another node.
NODE|Gives the slot to a node.
STABLE|Ends the move of the slot.
IMPORT|Moves these slots to this node.
CANCEL|Stops a move.
STATUS|Shows moves.
ID|By ID.
ALL|All.
CLIENT PAUSE ALL|All commands wait.
CLIENT PAUSE WRITE|Only commands that write wait.
SLOTSRANGE|Only these slots.
ORDERBY|Sorts by a value.
RANGES|The ranges, after their number.
YES|Yes.
NO|No.
ON|Turns it on.
OFF|Turns it off.
CLIENT REPLY SKIP|Leaves out the answer to the next command.
CLIENT KILL TYPE|Only connections of this kind.
CLIENT LIST TYPE|Only connections of this kind.
USER|Only connections of this user.
ADDR|Only this address of a client.
LADDR|Only connections to this address of the server.
SKIPME|\`yes\` leaves this connection open. This is the default.
MAXAGE|Only connections that are older.
NORMAL|Normal clients.
MASTER|The connection to the master.
REPLICA|Replicas.
SLAVE|Replicas. Old name.
PUBSUB|Clients that listen to channels.
REDIRECT|Sends the messages to another connection.
PREFIX|Only keys that begin with this.
BCAST|Tells about all keys with the prefix, not only those that were read.
OPTIN|Tracks only keys after \`CLIENT CACHING yes\`.
OPTOUT|Tracks all keys except after \`CLIENT CACHING no\`.
NOLOOP|Does not tell about own changes.
LIB-NAME|Name of the library.
LIB-VER|Version of the library.
CLIENT UNBLOCK TIMEOUT|As if the time were over. This is the default.
CLIENT UNBLOCK ERROR|With an error.
SETNAME|Gives the connection a name.
NO ONE|Ends being a replica. The server becomes a master and keeps its keys.
NO-EVICT|Protection from being deleted when memory gets low.
FILTERBY|Only commands that fit.
MODULE|Only commands of a module.
ACLCAT|Only commands of a group.
PATTERN|Only names that fit the pattern.
RESET|Empties the list.
METRICS|What is measured.
CPU|Time of the processor.
NET|Traffic of the network.
DURATION|Stops after this many seconds.
SAMPLE|Checks only one of this many keys.
SLOTS|Only these hash slots.
SAMPLES|How many elements it checks.
VERSION|Which picture it draws.
CONFIG|Setting for the module.
ARGS|Arguments for the module.
LIBRARYNAME|Only libraries whose name fits.
WITHCODE|Shows the code too.
FUNCTION RESTORE FLUSH|Deletes all old libraries first.
APPEND|Keeps the old libraries. Fails if a name exists twice.
BYTE|Counts in bytes. This is the default.
BIT|Counts in bits.
ZEROS|Finds bits that are 0 instead.
AND|Bits that are 1 in all keys.
OR|Bits that are 1 in at least one key.
XOR|Bits that are 1 in an odd number of keys.
NOT|Turns every bit around. Allows only one key.
DIFF|Bits that are 1 in the first key but in none of the others.
DIFF1|Bits that are 1 in one of the other keys but not in the first.
ANDOR|Bits that are 1 in the first key and in at least one other.
ONE|Bits that are 1 in exactly one key.
ARGREP AND|All conditions must fit.
ARGREP OR|One condition must fit. This is the default.
AROP AND|Combines the bits with AND.
AROP OR|Combines the bits with OR.
AROP XOR|Combines the bits with XOR.
USED|Counts the filled places.
EXACT|Only values that are equal to this.
GLOB|Only values that fit this pattern with \`*\` and \`?\`.
RE|Only values that fit this regular expression.
NOCASE|Ignores upper and lower case.
BITFIELD SET|Writes a number and shows the old one.
INCRBY|Adds to a number.
OVERFLOW|What happens if the number gets too large.
WRAP|Starts again from the other end. This is the default.
SAT|Stays at the limit.
BITFIELD FAIL|Changes nothing.
BYINT|Adds a whole number.
BYFLOAT|Adds a decimal number.
SATURATE|Stays at the limit instead of refusing.
LBOUND|Lowest result.
UBOUND|Highest result.
LEN|Shows only the length.
IDX|Shows the positions in both texts.
MINMATCHLEN|Leaves out shorter pieces.
WITHMATCHLEN|Shows the length of each piece.
FROMMEMBER|Around a saved place.
FROMLONLAT|Around a point.
BYRADIUS|In a circle.
BYBOX|In a rectangle.
M|Meters.
KM|Kilometers.
FT|Feet.
MI|Miles.
CAPACITY|How many items are expected.
BF.INFO CAPACITY|Shows how many items fit.
ERROR|Largest part of wrong \`1\` answers.
EXPANSION|How many times larger each new part is.
NOCREATE|Fails if the filter is missing.
NONSCALING|Does not grow. Fails when it is full.
ITEMS|The items.
SIZE|Shows the memory in bytes.
FILTERS|Shows the number of parts.
BF.INFO ITEMS|Shows the number of items.
BUCKETSIZE|Number of items in each bucket.
MAXITERATIONS|How often items are moved to find a free place.
CELL_SIZE|Size of each counter.
COMPRESSION|How exact it is.
OVERRIDE|Replaces the result key instead of adding to it.
WITHCOUNT|Shows the counts too.
INDENT|Text for each level of indentation.
NEWLINE|Text at the end of each line.
SPACE|Text after each \`:\`.
FORMAT|Format of the data.
MEMORY|Shows the size in bytes.
HELP|Shows the help.
FPHA|How arrays of decimal numbers are saved.
RETENTION|How long values are kept.
ENCODING|How the values are saved.
COMPRESSED|Compressed. This is the default.
UNCOMPRESSED|Not compressed.
CHUNK_SIZE|Memory of each part in bytes.
DUPLICATE_POLICY|What happens if there is already a value for the same moment.
ON_DUPLICATE|What happens now if there is already a value for the same moment.
IGNORE|Drops a value that is almost the same as the last one.
LABELS|Labels to find the time series, as pairs of name and value.
TS.QUERYLABELS LABELS|Lists the names of the labels.
TS.QUERYLABELS VALUES|Lists the values of a label.
TIMESTAMP|Moment of the value.
LATEST|Also shows the value of a time span that is not over yet.
FILTER_BY_TS|Only these moments.
FILTER_BY_VALUE|Only values in this range.
WITHLABELS|Shows all labels too.
SELECTED_LABELS|Shows these labels too.
ALIGN|To which moment the time spans are aligned.
AGGREGATION|Summarizes the values of each time span.
BUCKETTIMESTAMP|Which moment stands for a time span.
EMPTY|Also shows time spans without values.
EXCLUDEEMPTY|Leaves out time series without values.
FILTER|Condition.
GROUPBY|Groups the results.
REDUCE|How each group is summarized.
VADD REDUCE|Makes the vectors shorter.
MAX_COUNT|Largest number of values.
AVG|Average.
RANGE|Difference between the largest and the smallest value.
FIRST|First value.
LAST|Last value.
STD.P|Standard deviation of all values.
STD.S|Standard deviation of a sample.
VAR.P|Variance of all values.
VAR.S|Variance of a sample.
TWA|Average, weighted by time.
COUNTNAN|Number of values that are not a number.
COUNTALL|Number of all values.
FP32|Vector as binary data.
VALUES|Vector as numbers. First their count, then the numbers.
ELE|The vector of an element that exists.
CAS|Does a part of the work in the background.
NOQUANT|Saves the numbers with full exactness.
BIN|Saves each number as one bit. Very small, but less exact.
Q8|Saves each number in 8 bits. This is the default.
EF|Effort of the search.
SETATTR|Attributes as JSON.
VADD M|Number of neighbours of each element.
RAW|Shows the internal form.
WITHATTRIBS|Shows the attributes too.
EPSILON|Largest distance.
FILTER-EF|How many elements it checks for the filter.
TRUTH|Compares with all elements. Exact, but slow.
NOTHREAD|Runs in the main thread.
FT.CREATE ON|What is indexed.
HASH|Hashes. This is the default.
JSON|JSON.
INDEXALL|Saves a list of all documents, which makes \`*\` faster.
ENABLE|On.
DISABLE|Off.
FT.CREATE PREFIX|Only keys that begin with this. First the number of texts.
LANGUAGE|Language for word forms.
LANGUAGE_FIELD|Field with the language.
SCORE|Weight of each document.
SCORE_FIELD|Field with the weight.
PAYLOAD_FIELD|Field with extra data.
MAXTEXTFIELDS|Allows more than 32 text fields later.
TEMPORARY|Deletes the index after this many seconds without use.
NOOFFSETS|Does not save the positions of words. Needs less memory.
NOHL|Turns off highlighting. Needs less memory.
NOFIELDS|Does not save in which field a word is.
NOFREQS|Does not save how often a word occurs.
STOPWORDS|Words that the search ignores. \`0\` means none.
SKIPINITIALSCAN|Does not index keys that already exist.
SCHEMA|The fields.
ADD|Adds a field.
AS|Gives it a name.
TEXT|Text in which words are searched.
TAG|Exact values, such as categories.
NUMERIC|Numbers.
GEO|Places.
GEOSHAPE|Areas.
VECTOR|Vectors, for a search by similarity.
WITHSUFFIXTRIE|Makes searches such as \`*word*\` faster.
INDEXEMPTY|Also indexes empty texts.
INDEXMISSING|Also finds documents without this field.
SORTABLE|Makes sorting by this field fast.
UNF|Sorts by the exact text, also with upper case and accents.
NOINDEX|Only for sorting. The search cannot use it.
NOCONTENT|Shows only the keys.
VERBATIM|Does not look for other forms of the words.
NOSTOPWORDS|Also searches for words such as "the".
WITHPAYLOADS|Shows the extra data too.
WITHSORTKEYS|Shows the values for sorting too.
GEOFILTER|Only places in a circle.
INKEYS|Only these keys.
INFIELDS|Only these fields.
RETURN|Shows only these fields. First their number.
SUMMARIZE|Shows only the parts around the hits.
FRAGS|Number of parts.
FT.SEARCH LEN|Length of each part in words.
SEPARATOR|Text between the parts.
HIGHLIGHT|Marks the hits.
TAGS|Texts before and after a hit.
SLOP|How many other words can be in between.
FT.SEARCH TIMEOUT|Time limit in milliseconds.
FT.AGGREGATE TIMEOUT|Time limit in milliseconds.
TIMEOUT|Time limit in milliseconds.
INORDER|The words must be in the same order.
EXPANDER|Extension for the query.
SCORER|Formula for the order of the results.
EXPLAINSCORE|Explains the score.
PAYLOAD|Extra data.
SORTBY|Sorts by a field.
PARAMS|Values for \`$name\` in the query. First the number of the words that follow.
DIALECT|Version of the query language. Vectors need at least 2.
LOAD|Loads more fields. First their number, or \`*\` for all.
APPLY|Calculates a new field.
WITHCURSOR|Reads the results step by step.
MAXIDLE|How long the cursor stays without use.
COUNT_DISTINCT|Number of different values.
COUNT_DISTINCTISH|Estimated number of different values.
STDDEV|Standard deviation.
QUANTILE|Percentile.
TOLIST|List of the different values.
FIRST_VALUE|First value.
RANDOM_SAMPLE|Random values.
COLLECT|Collects the rows of the group.
DISTINCT|Leaves out rows that are the same.
SEARCH|The text search.
VSIM|The vector search.
HYBRID|A search with \`FT.HYBRID\`.
FT.PROFILE AGGREGATE|A search with \`FT.AGGREGATE\`.
FT.PROFILE SEARCH|A search with \`FT.SEARCH\`.
LIMITED|Shows fewer details.
QUERY|The query.
YIELD_SCORE_AS|Name for the score.
KNN|The nearest neighbours.
K|Number of neighbours.
EF_RUNTIME|Effort of the search.
RERANK|Sorts the hits again with exact vectors.
SHARD_K_RATIO|Part of the results that each shard sends.
RADIUS|Largest distance.
FT.HYBRID RANGE|All within a distance.
POLICY|How the filter is used.
ADHOC|Checks each filtered document.
BATCHES|Works in batches.
BATCH_SIZE|Size of a batch.
COMBINE|How the two results are combined.
RRF|By the places in both results.
LINEAR|By the weighted scores.
CONSTANT|Constant of the formula.
WINDOW|How many results it takes into account.
FT.HYBRID ALPHA|Weight of the text search.
BETA|Weight of the vector search.
NOSORT|Does not sort.
DISTANCE|How many letters can be different.
TERMS|Uses a dictionary.
INCLUDE|Takes its words as suggestions.
EXCLUDE|Never suggests its words.
FUZZY|Allows one wrong letter.
FT.SUGGET MAX|Largest number of suggestions.
FT.SUGADD INCR|Adds to the score instead of replacing it.
DD|Also deletes the keys that are in the index.
CRASH-AFTER-ELECTION|After the election.
CRASH-AFTER-PROMOTION|After the change of the replica to a master.
SET|Changes settings.
TS.ADD FIRST|Keeps the old value.
TS.ADD LAST|Takes the new value.
TS.INFO DEBUG|Also shows internal details.
STRING|As JSON text. This is the default.
STRINGS|As JSON texts.
EXPAND1|As values of Redis, one level deep.
EXPAND|As values of Redis, with all levels.
BSON|As binary BSON data.
BF16|As 16-bit numbers of the kind "bfloat".
FP16|As 16-bit numbers.
FP64|As 64-bit numbers.
JSON.SET FP32|As 32-bit numbers.
MID|The middle of the time span.
START|The start of the time span. This is the default.
END|The end of the time span.
SPHERICAL|With places on the globe. This is the default.
FLAT|With plain coordinates.
WEIGHT|Weight of the field.
PHONETIC|Also finds words that sound alike.
FT.CREATE SEPARATOR|Sign between the tags. The default is a comma.
FT.ALTER SEPARATOR|Sign between the tags. The default is a comma.
CASESENSITIVE|Keeps upper and lower case apart.
NOSTEM|Does not look for other forms of the words.
REDUCE COUNT|Number of rows.
REDUCE MIN|Smallest value.
REDUCE MAX|Largest value.
WITHCURSOR COUNT|Results for each step.
EXPIREAT NX|Only if there is no lifetime yet.
HEXPIRE NX|Only if there is no lifetime yet.
HEXPIREAT NX|Only if there is no lifetime yet.
HPEXPIRE NX|Only if there is no lifetime yet.
HPEXPIREAT NX|Only if there is no lifetime yet.
PEXPIRE NX|Only if there is no lifetime yet.
PEXPIREAT NX|Only if there is no lifetime yet.
SEXPIRE NX|Only if there is no lifetime yet.
SEXPIREAT NX|Only if there is no lifetime yet.
SPEXPIRE NX|Only if there is no lifetime yet.
SPEXPIREAT NX|Only if there is no lifetime yet.
EXPIREAT XX|Only if there is a lifetime already.
HEXPIRE XX|Only if there is a lifetime already.
HEXPIREAT XX|Only if there is a lifetime already.
HPEXPIRE XX|Only if there is a lifetime already.
HPEXPIREAT XX|Only if there is a lifetime already.
PEXPIRE XX|Only if there is a lifetime already.
PEXPIREAT XX|Only if there is a lifetime already.
SEXPIRE XX|Only if there is a lifetime already.
SEXPIREAT XX|Only if there is a lifetime already.
SPEXPIRE XX|Only if there is a lifetime already.
SPEXPIREAT XX|Only if there is a lifetime already.
EXPIREAT GT|Only if the new lifetime is longer.
HEXPIRE GT|Only if the new lifetime is longer.
HEXPIREAT GT|Only if the new lifetime is longer.
HPEXPIRE GT|Only if the new lifetime is longer.
HPEXPIREAT GT|Only if the new lifetime is longer.
PEXPIRE GT|Only if the new lifetime is longer.
PEXPIREAT GT|Only if the new lifetime is longer.
SEXPIRE GT|Only if the new lifetime is longer.
SEXPIREAT GT|Only if the new lifetime is longer.
SPEXPIRE GT|Only if the new lifetime is longer.
SPEXPIREAT GT|Only if the new lifetime is longer.
EXPIREAT LT|Only if the new lifetime is shorter.
HEXPIRE LT|Only if the new lifetime is shorter.
HEXPIREAT LT|Only if the new lifetime is shorter.
HPEXPIRE LT|Only if the new lifetime is shorter.
HPEXPIREAT LT|Only if the new lifetime is shorter.
PEXPIRE LT|Only if the new lifetime is shorter.
PEXPIREAT LT|Only if the new lifetime is shorter.
SEXPIRE LT|Only if the new lifetime is shorter.
SEXPIREAT LT|Only if the new lifetime is shorter.
SPEXPIRE LT|Only if the new lifetime is shorter.
SPEXPIREAT LT|Only if the new lifetime is shorter.`);
export interface RedisSetting { kind: string; limits: string; /** i only at the start, h hidden, s secret, m several values */ flags: string; text: string }
export const SETTINGS = new Map(`rdbchecksum|yes||i|Checks the snapshot with a checksum.
daemonize|yes||i|Runs in the background. With systemd, keep it at \`no\`.
always-show-logo|yes||i|Always shows the logo at the start.
protected-mode|yes|||Without a password, only accepts connections from the same computer.
rdbcompression|yes|||Compresses the snapshot.
rdb-del-sync-files|yes|||Deletes snapshots that were only needed for replication.
activerehashing|yes|||Uses a little time regularly to give memory back.
stop-writes-on-bgsave-error|yes|||Refuses writes if saving fails, so that somebody notices it.
set-proc-title|yes||i|Shows details in the list of processes.
dynamic-hz|yes|||Works in the background more often when there are many clients.
lazyfree-lazy-eviction|yes|||Frees memory in the background when keys are deleted because memory is full.
lazyfree-lazy-expire|yes|||Frees memory in the background when the lifetime of keys is over.
lazyfree-lazy-server-del|yes|||Frees memory in the background when a command replaces a key.
lazyfree-lazy-user-del|yes|||Lets \`DEL\` work like \`UNLINK\`.
lazyfree-lazy-user-flush|yes|||Lets \`FLUSHALL\` and \`FLUSHDB\` work in the background.
repl-disable-tcp-nodelay|yes|||Sends fewer, larger packets to replicas. They get the data a little later.
repl-diskless-sync|yes|||Sends the first copy to replicas directly, without a file.
repl-rdb-channel|yes||h|Uses an extra connection for the first copy to a replica.
aof-rewrite-incremental-fsync|yes|||Writes to disk in small steps while the append-only file is written again.
no-appendfsync-on-rewrite|yes|||Does not wait for the disk while the append-only file is written again. New data can be lost.
cluster-require-full-coverage|yes|||The cluster stops answering if hash slots are missing.
rdb-save-incremental-fsync|yes|||Writes a snapshot to disk in small steps.
aof-load-truncated|yes|||Also starts if the end of the append-only file is missing.
aof-use-rdb-preamble|yes|||Begins the append-only file with a snapshot, which loads faster.
aof-timestamp-enabled|yes|||Saves times in the append-only file, to go back to a moment.
cluster-replica-no-failover|yes|||This replica never becomes master by itself.
replica-lazy-flush|yes|||A replica deletes its old data in the background.
replica-serve-stale-data|yes|||A replica also answers while it has no connection to the master.
replica-read-only|yes|||A replica refuses writes from clients.
replica-ignore-maxmemory|yes|||A replica does not delete keys by itself when memory is full.
jemalloc-bg-thread|yes|||The memory allocator gives memory back in the background.
activedefrag|yes|||Tidies up the memory while the server runs.
syslog-enabled|yes||i|Also writes messages to the system log.
cluster-enabled|yes||i|Runs the server as a node of a Redis Cluster.
cluster-bus-port-protected-mode|yes|||Protects the port between the nodes in the same way as \`protected-mode\`.
appendonly|yes|||Writes every change to the append-only file. After a crash, at most about a second is lost.
cluster-allow-reads-when-down|yes|||Allows reading while the cluster is down.
cluster-allow-pubsubshard-when-down|yes|||Allows shard channels while the cluster is down.
crash-log-enabled|yes|||Writes details to the log after a crash.
crash-memcheck-enabled|yes|||Tests the memory after a crash.
use-exit-on-panic|yes||h|Ends normally instead of with a crash after an internal error.
disable-thp|yes||i|Turns off large memory pages, which slow Redis down.
cluster-allow-replica-migration|yes|||Replicas move by themselves to masters without a replica.
replica-announced|yes|||Sentinel shows this replica to clients.
latency-tracking|yes|||Measures how long each command takes.
off-cpu-tracking|yes|||Notices when the server had to wait for the processor.
aof-disable-auto-gc|yes||h|Keeps old append-only files.
replica-ignore-disk-write-errors|yes|||A replica goes on if it cannot write to disk.
hide-user-data-from-log|yes|||Keeps user data out of the log.
lazyexpire-nested-arbitrary-keys|yes||h|Deletes expired keys also inside of scripts.
cluster-slot-stats-enabled|enum|no yes cpu net mem|m|Collects numbers about each hash slot.
lua-enable-deprecated-api|yes||ih|Allows old functions in Lua scripts. Not safe.
key-memory-histograms|yes|||Shows in \`INFO keysizes\` how much memory keys need.
bitmap-default-roaring|yes|||Saves new bitmaps in the compressed form.
stream-stats|yes|||Shows numbers about streams in \`INFO\`.
config-rewrite-source-aware|yes||ih|Lets \`CONFIG REWRITE\` note where a setting came from.
aclfile|text||i|File with the users and their rights.
unixsocket|text||i|Socket file for connections on the same computer.
pidfile|text||i|File with the number of the process.
replica-announce-ip|text|||Address under which this replica is shown.
masteruser|text||s|User name for the login at the master.
cluster-announce-ip|text|||Address under which this node is shown.
cluster-config-file|text||i|File in which the node saves the state of the cluster. Do not edit it.
cluster-announce-hostname|text|||Host name under which this node is shown.
cluster-announce-human-nodename|text|||Readable name of this node for the log.
syslog-ident|text||i|Name in the system log.
dbfilename|text|||Name of the snapshot file.
appendfilename|text||i|Beginning of the names of the append-only files.
appenddirname|text||i|Folder for the append-only files, inside of \`dir\`.
backupdirname|text||i|Folder for \`BACKUP\`, inside of \`dir\`.
preload-file|text||i|File with data that is loaded at the start.
server-cpulist|text||i|Processor cores for the main work.
bio-cpulist|text||i|Processor cores for work in the background.
aof-rewrite-cpulist|text||i|Processor cores for writing the append-only file again.
bgsave-cpulist|text||i|Processor cores for \`BGSAVE\`.
ignore-warnings|text|||Starts in spite of these warnings.
proc-title-template|text|||Pattern for the text in the list of processes.
bind-source-addr|text|||Own address for connections to other servers.
logfile|text||i|File for messages. \`""\` writes them to the terminal.
req-res-logfile|text||ih|Log of all requests for developers of Redis.
locale-collate|text|||Language rules for sorting text.
masterauth|text||s|Password for the login at the master.
requirepass|text||s|Password that clients need.
supervised|enum|upstart systemd auto no|i|Tells systemd or Upstart that the server is ready.
syslog-facility|enum|user local0 local1 local2 local3 local4 local5 local6 local7|i|Category in the system log.
repl-diskless-load|enum|disabled on-empty-db swapdb flushdb||If a replica loads the first copy without a file.
loglevel|enum|debug verbose notice warning nothing||How much is written to the log.
maxmemory-policy|enum|volatile-lru volatile-lfu volatile-random volatile-ttl volatile-lrm allkeys-lru allkeys-lfu allkeys-random allkeys-lrm noeviction||Which keys are deleted when \`maxmemory\` is reached.
appendfsync|enum|everysec always no||How often the append-only file is really written to disk.
oom-score-adj|enum|no yes relative absolute||If Linux should end Redis earlier or later when memory is full.
acl-pubsub-default|enum|allchannels resetchannels||If new users can use all channels.
sanitize-dump-payload|enum|no yes clients||Checks data of \`RESTORE\` thoroughly.
enable-protected-configs|enum|no yes local|i|Who can change protected settings such as \`dir\` with \`CONFIG SET\`.
enable-debug-command|enum|no yes local|i|Who can use \`DEBUG\`.
enable-module-command|enum|no yes local|i|Who can use \`MODULE\`.
cluster-preferred-endpoint-type|enum|ip hostname unknown-endpoint||How a node names other nodes to clients.
propagation-error-behavior|enum|ignore panic panic-on-replicas||What happens if a command from the master fails on a replica.
shutdown-on-sigint|enum|default save nosave now force|m|What Ctrl+C does.
shutdown-on-sigterm|enum|default save nosave now force|m|What a normal \`kill\` does.
io-threads-client-types|enum|all replication-compressed master-compressed replica-compressed replication master replica normal|im|Which connections use the extra threads.
databases|number|1..|i|Number of databases. \`SELECT\` counts from 0.
port|number|0..65535||Port for clients. \`0\` turns connections without TLS off.
io-threads|number|1..128|i|Number of threads for the network.
prefetch-batch-max-size|number|0..|h|How many commands are prepared together.
auto-aof-rewrite-percentage|number|0..||Writes the append-only file again when it has grown by this many percent. \`0\` never.
cluster-replica-validity-factor|number|0..||How old the data of a replica can be so that it still becomes master.
list-max-listpack-size|number|||Size of the parts of a list. Negative numbers: \`-1\` is 4 KB, \`-2\` is 8 KB, up to \`-5\` with 64 KB.
tcp-keepalive|number|0..||After this many seconds, tests if a client is still there.
cluster-migration-barrier|number|0..||How many replicas a master keeps before one moves to another master.
active-defrag-cycle-min|number|1..99||Smallest part of the processor for tidying memory, in percent.
active-defrag-cycle-max|number|1..99||Largest part of the processor for tidying memory, in percent.
active-defrag-threshold-lower|number|0..1000||Starts to tidy the memory from this many percent of waste.
active-defrag-threshold-upper|number|0..1000||Tidies with full effort from this many percent of waste.
lfu-log-factor|number|0..||How slowly the counter for frequent use grows.
lfu-decay-time|number|0..||After how many minutes the counter for frequent use falls.
replica-priority|number|0..||Sentinel prefers replicas with a low number. \`0\` never becomes master.
repl-diskless-sync-delay|number|0..||Seconds to wait for more replicas before the first copy starts.
maxmemory-samples|number|1..64||How many keys are compared to find the one to delete.
maxmemory-eviction-tenacity|number|0..100||How much time deleting keys can take when memory is full.
timeout|number|0..||Closes a client that does nothing for this many seconds. \`0\` never.
replica-announce-port|number|0..65535||Port under which this replica is shown.
tcp-backlog|number|0..|i|How many new connections can wait.
cluster-port|number|0..65535|i|Port between the nodes. \`0\` means \`port\` plus 10000.
cluster-announce-bus-port|number|0..65535||Port between the nodes that is shown to others.
cluster-announce-port|number|0..65535||Port for clients that is shown to others.
cluster-announce-tls-port|number|0..65535||TLS port for clients that is shown to others.
repl-timeout|number|1..||After this many seconds without an answer, the connection of a replica is lost.
repl-ping-replica-period|number|1..||Every how many seconds the master tests its replicas.
list-compress-depth|number|0..||How many parts at both ends of a list stay uncompressed. \`0\` compresses nothing.
rdb-key-save-delay|number||h|Pause after each key, for tests.
key-load-delay|number||h|Pause while loading, for tests.
active-expire-effort|number|1..10||How eagerly expired keys are deleted, from 1 to 10.
hz|number|0..||How often per second it works in the background.
min-replicas-to-write|number|0..||Refuses writes if fewer replicas than this are connected.
min-replicas-max-lag|number|0..||A replica counts for \`min-replicas-to-write\` only if its last message is at most this many seconds old.
watchdog-period|number|0..|h|Watches for long delays, for developers of Redis.
shutdown-timeout|number|0..||How many seconds a stop waits for replicas.
repl-diskless-sync-max-replicas|number|0..||Starts the first copy at once when this many replicas wait.
cluster-compatibility-sample-ratio|number|0..100||Part of the commands that is checked for use in a cluster, in percent.
cluster-slot-migration-max-archived-tasks|number|1..|h|How many finished moves are remembered.
lookahead|number|1..||How many commands of each client are prepared together.
slowlog-entry-max-argc|number|2..||How many arguments are kept for each slow command.
repl-compression|number|0..22|i|Compresses the data to replicas, from 1 to 22. \`0\` is off.
repl-compression-max-latency|number|0..||How long compressed data can wait.
maxclients|number|1..||Largest number of clients.
unixsocketperm|octal|0..0777|i|Rights of the socket file, such as \`700\`.
socket-mark-id|number|0..|i|Mark for the network packets, for firewall rules.
max-new-connections-per-cycle|number|1..1000||How many new connections are accepted at a time.
max-new-tls-connections-per-cycle|number|1..1000||How many new TLS connections are accepted at a time.
array-slice-size|number|||How many places each part of an array has.
array-sparse-kmax|number|0..256||From how many values on a part of an array is saved completely.
array-sparse-kmin|number|0..256||Under how many values a part of an array is saved sparsely again.
client-default-resp|number|2..3|ih|Version of the protocol for new connections.
active-defrag-max-scan-fields|number|1..||Larger keys are tidied up in several steps.
slowlog-max-len|number|0..||How many slow commands are remembered.
slowlog-entry-max-string-len|number|1..||How long each argument of a slow command can be.
acllog-max-len|number|0..||How many refused commands and logins are remembered.
busy-reply-threshold|number|0..||After this many milliseconds of a script, other clients get the error \`BUSY\`.
cluster-node-timeout|number|0..||After this many milliseconds, a node counts as down.
cluster-ping-interval|number|0..|h|Every how many milliseconds nodes test each other.
cluster-slot-migration-handoff-max-lag-bytes|size|0..||How much data can be missing when a slot changes its node.
cluster-slot-migration-write-pause-timeout|number|0..||How long writes can wait while a slot changes its node, in milliseconds.
cluster-slot-migration-sync-buffer-drain-timeout|number|0..|h|How long the rest of the data can take, in milliseconds.
slowlog-log-slower-than|number|-1..||Remembers commands that take longer, in microseconds: \`10000\` is 10 milliseconds. A negative number turns it off.
latency-monitor-threshold|number|0..||Remembers delays from this many milliseconds. \`0\` is off.
proto-max-bulk-len|size|||Largest size of a single value.
stream-node-max-entries|number|0..||How many messages each part of a stream has.
stream-idmp-duration|number|||How many seconds a stream remembers senders, to notice messages that come twice.
stream-idmp-maxsize|number|||How many messages of each sender a stream remembers.
repl-backlog-size|size|1..||Memory for changes that a replica has missed. If it is too small, a complete copy is needed.
replica-full-sync-buffer-limit|size|0..||How much data a replica can collect during the first copy.
maxmemory|size|0..||Largest memory for data. \`0\` means no limit.
cluster-link-sendbuf-limit|size|0..||Largest buffer for each connection between nodes.
hash-max-listpack-entries|number|0..||Up to this many fields, a hash is saved compactly.
hash-min-template-entries|number|0..||From this many fields on, hashes with the same field names share them. \`0\` is off.
hash-max-template-entries|number|0..||Up to this many fields, hashes share their field names. \`0\` means no limit.
hash-rdb-load-min-template-entries|number|0..||Like \`hash-min-template-entries\`, while a snapshot is loaded.
hash-rdb-load-max-template-entries|number|0..||Like \`hash-max-template-entries\`, while a snapshot is loaded.
hash-rdb-load-template-disassembly-threshold|number|0..||Undoes shared field names after loading if too few hashes use them.
set-max-intset-entries|number|0..||Up to this many whole numbers, a set is saved compactly.
set-max-listpack-entries|number|0..||Up to this many members, a set is saved compactly.
set-max-listpack-value|number|0..||Up to this length of its members in bytes, a set is saved compactly.
zset-max-listpack-entries|number|0..||Up to this many members, a sorted set is saved compactly.
active-defrag-ignore-bytes|size|1..||Does not tidy the memory if less than this is wasted.
hash-max-listpack-value|size|0..||Up to this length of its values in bytes, a hash is saved compactly.
stream-node-max-bytes|size|0..||Size of each part of a stream.
zset-max-listpack-value|size|0..||Up to this length of its members in bytes, a sorted set is saved compactly.
hll-sparse-max-bytes|size|0..||Up to this size, a HyperLogLog is saved compactly.
tracking-table-max-keys|number|0..||How many keys are remembered for \`CLIENT TRACKING\`.
client-query-buffer-limit|size|||Largest size of a request.
maxmemory-clients|size%|-100..||Largest memory for all clients together, as a size or in percent of \`maxmemory\`.
repl-backlog-ttl|number|0..||After this many seconds without replicas, the memory for missed changes is freed.
backup-sealed-ttl|number|0..||Deletes a finished backup after this many seconds. \`0\` never.
auto-aof-rewrite-min-size|size|0..||Does not write the append-only file again if it is smaller.
loading-process-events-interval-bytes|number|1024..|h|How often clients are answered while data is loaded.
aof-load-corrupt-tail-max-size|number|0..||Up to this size, a damaged end of the append-only file is cut off.
tls-port|number|0..65535||Port for connections with TLS.
tls-session-cache-size|number|0..||How many TLS sessions are remembered.
tls-session-cache-timeout|number|0..||For how many seconds a TLS session is remembered.
tls-cluster|yes|||Uses TLS between the nodes.
tls-replication|yes|||Uses TLS to the master.
tls-auth-clients|enum|no yes optional||If clients need a certificate.
tls-auth-clients-user|enum|CN off||Takes the user name from the certificate of the client.
tls-prefer-server-ciphers|yes|||The server chooses the cipher.
tls-session-caching|yes|||Remembers TLS sessions for a faster start.
tls-cert-file|text|||Certificate of the server.
tls-key-file|text|||Secret key of the server.
tls-key-file-pass|text||s|Password of the secret key.
tls-client-cert-file|text|||Certificate for connections to other servers.
tls-client-key-file|text|||Secret key for connections to other servers.
tls-client-key-file-pass|text||s|Password of the secret key for connections to other servers.
tls-dh-params-file|text|||File with numbers for the key exchange of old clients.
tls-ca-cert-file|text|||Certificate authority with which others are checked.
tls-ca-cert-dir|text|||Folder with certificate authorities.
tls-protocols|text|||Allowed versions of TLS.
tls-ciphers|text|||Allowed ciphers up to TLS 1.2.
tls-ciphersuites|text|||Allowed ciphers of TLS 1.3.
tls-groups|text|||Allowed groups for the key exchange.
tls-expected-peer-name|text|||Names that the certificate of the other server must have.
dir|special|||Folder for the files with data. It is also the working folder.
save|special||m|When a snapshot is written: after so many seconds, if at least so many keys changed.
client-output-buffer-limit|special||m|Closes clients that read too slowly: kind, hard limit, soft limit and seconds.
oom-score-adj-values|special||m|Three values for Linux: master, replica and background process.
notify-keyspace-events|special|||Which events about keys are sent as messages.
bind|special||m|Own addresses on which the server listens. \`-\` before an address: no error if it is missing.
replicaof|special||im|Makes this server a replica of a master: computer and port.
latency-tracking-info-percentiles|special||m|Which percentiles \`INFO latencystats\` shows.`.split('\n').map((l): [string, RedisSetting] => { const [name, kind, limits, flags, text] = l.split('|'); return [name, { kind, limits, flags, text }]; }));
/** Old names of settings. */
export const OLD_SETTINGS = pairs(`cluster-slave-no-failover|cluster-replica-no-failover
slave-lazy-flush|replica-lazy-flush
slave-serve-stale-data|replica-serve-stale-data
slave-read-only|replica-read-only
slave-ignore-maxmemory|replica-ignore-maxmemory
slave-announce-ip|replica-announce-ip
server_cpulist|server-cpulist
bio_cpulist|bio-cpulist
aof_rewrite_cpulist|aof-rewrite-cpulist
bgsave_cpulist|bgsave-cpulist
cluster-slave-validity-factor|cluster-replica-validity-factor
list-max-ziplist-size|list-max-listpack-size
slave-priority|replica-priority
slave-announce-port|replica-announce-port
repl-ping-slave-period|repl-ping-replica-period
min-slaves-to-write|min-replicas-to-write
min-slaves-max-lag|min-replicas-max-lag
lua-time-limit|busy-reply-threshold
hash-max-ziplist-entries|hash-max-listpack-entries
zset-max-ziplist-entries|zset-max-listpack-entries
hash-max-ziplist-value|hash-max-listpack-value
zset-max-ziplist-value|zset-max-listpack-value
slaveof|replicaof`);
export const SETTING_VALUES = pairs(`volatile-lru|Deletes the keys with a lifetime that were not used for the longest time.
volatile-lfu|Deletes the keys with a lifetime that are used least often.
volatile-random|Deletes random keys with a lifetime.
volatile-ttl|Deletes the keys whose lifetime ends first.
volatile-lrm|Deletes the keys with a lifetime that were not changed for the longest time.
allkeys-lru|Deletes the keys that were not used for the longest time. Good for a cache.
allkeys-lfu|Deletes the keys that are used least often. Good for a cache.
allkeys-random|Deletes random keys.
allkeys-lrm|Deletes the keys that were not changed for the longest time.
noeviction|Deletes nothing. Commands that need memory get an error.
debug|Very much, for searching for errors.
verbose|Much.
notice|A normal amount.
warning|Only important messages.
nothing|Nothing.
upstart|For Upstart.
systemd|For systemd, with \`Type=notify\`.
auto|Finds out by itself.
everysec|Every second. After a crash, at most about one second is lost.
always|After every write. Very safe, but slow.
disabled|Never.
on-empty-db|Only if the replica is empty.
swapdb|Keeps the old data in memory until the new data is there.
flushdb|Always. Deletes the old data first.
optional|Not needed, but checked if there is one.
relative|Relative to the value at the start.
absolute|Exactly these values.
allchannels|All channels.
resetchannels|No channels.
clients|Only for normal clients.
local|Only from the same computer.
ip|By address.
hostname|By host name.
unknown-endpoint|Without an address. The client takes the one that it already uses.
ignore|Goes on.
panic|Stops the server.
panic-on-replicas|Stops only replicas.
default|Saves if saving is set up.
nosave|Does not save.
now|Does not wait for replicas.
force|Stops even if saving fails.
cpu|Time of the processor.
net|Traffic of the network.
mem|Memory.
all|All connections.
normal|Normal clients.
replication|Connections between master and replicas.
master|The connection to the master.
replica|Connections to replicas.
replication-compressed|Compressed connections between master and replicas.
master-compressed|The connection to the master, if it is compressed.
replica-compressed|Connections to replicas, if they are compressed.
CN|From the name (CN) in the certificate.`);
/** Settings that begin with \`sentinel\`: their arguments and meaning. */
export const SENTINEL = pairs(`monitor|name ip port quorum|Watches a master: name, address, port, and how many Sentinels must agree that it is down.
down-after-milliseconds|name milliseconds|After this many milliseconds without an answer, the master counts as down.
failover-timeout|name milliseconds|Time limit for a change of the master, in milliseconds.
parallel-syncs|name number|How many replicas change to the new master at the same time.
notification-script|name file|Program that runs after a problem.
client-reconfig-script|name file|Program that runs after a change of the master.
auth-pass|name password|Password for the login at the master.
auth-user|name user|User name for the login at the master.
rename-command|name command command|Name that a command has on the master.
announce-ip|address|Address under which this Sentinel is shown.
announce-port|port|Port under which this Sentinel is shown.
deny-scripts-reconfig|yes|\`SENTINEL SET\` cannot change scripts.
sentinel-user|user|User name for the login at other Sentinels.
sentinel-pass|password|Password for the login at other Sentinels.
resolve-hostnames|yes|Allows host names instead of addresses.
announce-hostnames|yes|Shows host names instead of addresses.
tls-verify-hostnames|yes|Checks the names in certificates.
master-reboot-down-after-period|name milliseconds|How long a master can say that it is loading data after a restart.
current-epoch|number|Written by Sentinel itself.
myid|id|Written by Sentinel itself.
config-epoch|name number|Written by Sentinel itself.
leader-epoch|name number|Written by Sentinel itself.
known-replica|name address port|Written by Sentinel itself.
known-slave|name address port|Written by Sentinel itself.
known-sentinel|name address port id|Written by Sentinel itself.`);
/** Groups of commands for ACL rules. */
export const CATEGORIES = pairs(`keyspace|Commands about keys, such as \`DEL\`, \`EXPIRE\` and \`KEYS\`.
read|Commands that read.
write|Commands that write.
set|Commands for sets.
sortedset|Commands for sorted sets.
list|Commands for lists.
hash|Commands for hashes.
string|Commands for simple values.
array|Commands for arrays.
bitmap|Commands for bits.
hyperloglog|Commands for HyperLogLogs.
geo|Commands for places.
stream|Commands for streams.
pubsub|Commands for channels.
admin|Commands to manage the server.
fast|Fast commands.
slow|All commands that are not fast.
blocking|Commands that can wait.
dangerous|Commands that can harm, such as \`FLUSHALL\`, \`KEYS\` and \`CONFIG\`.
connection|Commands about the connection.
transaction|Commands for transactions.
scripting|Commands for scripts.
all|All commands.
ratelimit|Commands to limit how often something happens.
json|Commands for JSON.
search|Commands for the search.
timeseries|Commands for time series.
bloom|Commands for Bloom filters.
cuckoo|Commands for cuckoo filters.
cms|Commands for count-min sketches.
topk|Commands for top-k lists.
tdigest|Commands for t-digests.`);
/** Letters of \`notify-keyspace-events\`. */
export const EVENTS = pairs(`K|Messages on the channel of the key (\`__keyspace@0__:key\`).
E|Messages on the channel of the event (\`__keyevent@0__:event\`).
g|General commands such as \`DEL\` and \`EXPIRE\`.
$|Simple values.
l|Lists.
s|Sets.
h|Hashes.
z|Sorted sets.
x|Keys whose lifetime is over.
e|Keys that were deleted because memory was full.
t|Streams.
d|Types of modules.
m|Keys that were asked for but do not exist.
n|New keys.
b|Bitmaps in the compressed form.
a|Arrays.
o|A key was replaced.
c|The type of a key changed.
S|Messages about single fields, on the channel of the key.
T|Messages about single fields, on the channel of the event.
I|Messages about single fields, on a channel of each field.
V|Messages about single fields, on a channel of key and event.
A|Short for \`g$lshzxetdba\`.`);
/** Error code or text, short meaning, and what helps. */
export const ERRORS = `WRONGTYPE|The key has another type|The command does not fit the type of the key: for example \`GET\` on a list. Look with \`TYPE key\`, and use another command or another key.
NOAUTH|Login needed|The server wants a password. Use \`AUTH\`, or \`redis-cli --askpass\`.
WRONGPASS|Login refused|User name or password is wrong, or the user is turned off. Look with \`ACL GETUSER name\`.
NOPERM|The user has no right|The user may not run this command, or not use this key or channel. \`ACL LOG\` shows the reason, \`ACL SETUSER\` changes the rights.
OOM|Memory is full|\`maxmemory\` is reached, and \`maxmemory-policy\` found nothing to delete. Delete keys, raise \`maxmemory\`, or choose a policy such as \`allkeys-lru\`.
MISCONF|Saving fails|Redis cannot write its snapshot, so it refuses writes. Look into the log. Often the disk is full, or the right to write into \`dir\` is missing.
MOVED|The key is on another node|The cluster keeps this hash slot on another node. Use a cluster client, or \`redis-cli -c\`.
ASK|The hash slot is moving|Ask the named node for this one command. Cluster clients and \`redis-cli -c\` do this by themselves.
CROSSSLOT|The keys are on different nodes|In a cluster, all keys of a command must have the same hash slot. Give them the same part in braces: \`{user:1}:name\` and \`{user:1}:mail\`.
CLUSTERDOWN|The cluster does not work|Hash slots are missing, or too many nodes are down. Look with \`CLUSTER INFO\` and \`redis-cli --cluster check host:port\`.
TRYAGAIN|The keys are just being moved|Wait a moment and try again.
READONLY|This server is a replica|Write to the master. \`ROLE\` or \`INFO replication\` shows its address.
MASTERDOWN|The replica has no connection to its master|Check the master and the network. With \`replica-serve-stale-data yes\`, the replica answers with old data.
LOADING|The server is still loading its data|Wait until loading is done. \`INFO persistence\` shows how far it is.
BUSY|A script is running too long|\`SCRIPT KILL\` or \`FUNCTION KILL\` ends it if it has not written anything. Otherwise only \`SHUTDOWN NOSAVE\` helps, and new data is lost.
BUSYKEY|The key exists already|\`RESTORE\` does not replace a key. Add \`REPLACE\`.
NOSCRIPT|The script is not known|The server has forgotten the script, for example after a restart. Send it again with \`EVAL\` or \`SCRIPT LOAD\`.
EXECABORT|The transaction was dropped|A command after \`MULTI\` had a mistake, so \`EXEC\` ran nothing. Look at the errors before it.
NOREPLICAS|Too few replicas|\`min-replicas-to-write\` wants more replicas than are connected. Check the replicas.
NOTBUSY|No script is running|There is nothing that \`SCRIPT KILL\` could end.
UNKILLABLE|The script has already written|It cannot be ended without half-done data. Wait, or use \`SHUTDOWN NOSAVE\`, and new data is lost.
BUSYGROUP|The group exists already|\`XGROUP CREATE\` found a group with this name. You can ignore this if you only want to be sure that it exists.
NOGROUP|The group or the stream does not exist|Create it with \`XGROUP CREATE key group $ MKSTREAM\`.
NOPROTO|This version of the protocol is unknown|\`HELLO\` allows \`2\` and \`3\`.
DENIED|Protected mode|The server has no password and only accepts connections from its own computer. Set a password and \`bind\`. Do not only turn off \`protected-mode\`.
INPROG|A failover is running already|Wait until it is done.
NOGOODSLAVE|No replica can become master|Sentinel found no healthy replica. Check that the replicas are connected and that \`replica-priority\` is not 0.
NOQUORUM|Too few Sentinels|Not enough Sentinels can be reached. Check the others.
ERR syntax error|Mistake in the arguments|An option is misspelled, at the wrong place, or does not fit another one. Check the command with CMDUS.
ERR unknown command|The command does not exist|It is misspelled, needs a newer version or a module, or was renamed in \`redis.conf\`.
ERR wrong number of arguments|Too many or too few arguments|A value with spaces needs quotes.
ERR value is not an integer or out of range|A whole number is needed|The argument, or the value of the key for \`INCR\`, is no whole number, or it has more than 64 bits.
ERR value is not a valid float|A number is needed|Write a decimal number with a point, for example \`1.5\`.
ERR invalid expire time|The lifetime is wrong|It must be larger than 0.
ERR no such key|The key does not exist|Check the name and the number of the database.
ERR index out of range|This position does not exist|The list is shorter. Look with \`LLEN\`.
ERR DB index is out of range|This database does not exist|\`databases\` sets their number, usually 16. A cluster usually has only database 0.
ERR max number of clients reached|Too many connections|Raise \`maxclients\`, or close connections. Often a program opens a new connection for every request.
ERR MULTI calls can not be nested|A transaction is already open|End it with \`EXEC\` or \`DISCARD\` first.
ERR EXEC without MULTI|There is no open transaction|Begin with \`MULTI\`.
called without any password|The server needs no password|Log in without a password, or set one with \`requirepass\`.
Could not connect|No connection|\`Connection refused\`: the server does not run, or it listens on another address or port. Check \`bind\`, \`port\` and the firewall.`.split('\n').map(l => { const [key, title, help] = l.split('|'); return { key, title, help }; });
