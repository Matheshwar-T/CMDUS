/**
 * The directives and variables of nginx 1.31.11 and of its documentation. Names, places and numbers of values come from the
 * source and the documentation; the descriptions are our own.
 */

export interface Directive {
  name: string;
  /** Places with the allowed number of values: `hsl:12b` means http, server and location, one or two values and a block. */
  places: { in: string; args: string }[];
  /** `p`: only in NGINX Plus, `x`: from an extra module, `o`: obsolete. */
  kind: string;
  /** Type of the values: time, size, number, file, address, uri, code, regex, or the allowed words in braces. */
  type: string;
  usual: string;
  text: string;
}

/** Letters of the places. */
export const PLACES: Record<string, string> = {
  m: 'the main level', e: '`events`', h: '`http`', s: '`server`', l: '`location`', u: '`upstream`', i: '`if` in `server`', j: '`if` in `location`', x: '`limit_except`',
  S: '`stream`', T: '`server` in `stream`', U: '`upstream` in `stream`', M: '`mail`', N: '`server` in `mail`', O: '`oidc_provider`', A: '`acme_issuer`', G: '`mgmt`',
};

/** Whom directives with a common beginning are about. */
const FAMILY: Record<string, string> = { proxy: 'the server behind nginx', fastcgi: 'the FastCGI server', scgi: 'the SCGI server', uwsgi: 'the uwsgi server', grpc: 'the gRPC server', memcached: 'memcached', tunnel: 'the other server', db: 'the database', zone_sync: 'the other nginx servers', js_fetch: 'the other server' };

// name|places|kind|type|default|description
const ROWS = `absolute_redirect|hsl:f|||on|Writes redirects with the full address. \`off\` writes only the path.
accept_mutex|e:f|||off|Workers accept new connections in turn.
accept_mutex_delay|e:1||t|500ms|How long a worker waits until it tries to accept connections again.
accept_terms_of_service|A|x|||Accepts the terms of the certificate authority.
access_log|hsljxST:+||f|logs/access.log combined|File for the list of all requests, and its format. \`off\` writes none.
account_key|A|x|||Key of the account at the certificate authority.
acme_certificate|s|x|||Gets a certificate from this issuer, for the names of this server or the given ones.
acme_issuer|h:b?|x|||Describes a certificate authority that gives certificates by ACME, such as Let's Encrypt.
acme_shared_zone|h|x||zone=ngx_acme_shared:256k|Size of the shared memory of the ACME module.
add_after_body|hsl:1||u||Puts the answer of this address after the content.
add_before_body|hsl:1||u||Puts the answer of this address before the content.
add_header|hslj:23||||Adds a header field to the answer. With \`always\` also for errors.
add_header_inherit|hslj:1||{merge,off,on}|on|How \`add_header\` lines of the outer block are taken over.
add_trailer|hslj:23||||Adds a field after the content of the answer.
add_trailer_inherit|hslj:1||{merge,off,on}|on|How \`add_trailer\` lines of the outer block are taken over.
addition_types|hsl:+|||text/html|Types of content that get text added, besides \`text/html\`.
aio|hsl:1|||off|Reads files without blocking other requests. \`threads\` uses extra threads.
aio_write|hsl:f|||off|Uses \`aio\` also for writing files.
alias|l:1||f||Folder that replaces the path of the location. The part that matched the location is cut off.
allow|hslxST:1||||Lets this address or network in. \`all\` means everyone.
ancient_browser|hsl:+||||Text in the name of a browser that marks it as old.
ancient_browser_value|hsl:1|||1|Value of \`$ancient_browser\` for old browsers.
api|l|p|||Turns on the REST API of nginx here. Protect this location.
auth_basic|hslx:1|||off|Asks for a name and password. The text is shown to the visitor. \`off\` turns it off.
auth_basic_user_file|hslx:1||f||File with names and hashed passwords, as \`htpasswd\` writes it.
auth_delay|hsl:1||t|0s|Waits this long before it answers with 401, so that passwords are hard to guess by time.
auth_http|MN:1||u||Server that checks logins for mail, by HTTP.
auth_http_header|MN:2||||Adds a header field to requests to the login server.
auth_http_pass_client_cert|MN:f|||off|Sends the certificate of the user to the login server.
auth_http_timeout|MN:1||t|60s|How long nginx waits for the login server.
auth_jwt|hslx|p||off|Checks a JSON Web Token (JWT) before it gives access.
auth_jwt_claim_set|h|p|||Saves a claim of the token in a variable.
auth_jwt_header_set|h|p|||Saves a header field of the token in a variable.
auth_jwt_key_cache|hsl|p|t|0|How long nginx keeps the keys for tokens.
auth_jwt_key_file|hslx|p|f||File with the keys that check the tokens.
auth_jwt_key_request|hslx|p|u||Address that returns the keys that check the tokens.
auth_jwt_leeway|hsl|p|t|0s|How far the clocks may differ when the times of a token are checked.
auth_jwt_require|hslx|p|||More conditions that a token must meet.
auth_jwt_type|hslx|p|{encrypted,nested,signed}|signed|Kind of token: signed, encrypted or both.
auth_oidc|hsl|p||off|Asks visitors to log in with this service.
auth_request|hsl:1||u|off|Asks this address first if the visitor may enter. 2xx means yes, 401 and 403 mean no.
auth_request_set|hsl:2||||Saves a value from the answer of \`auth_request\` in a variable.
auth_require|hslx|p||off|Gives access only if all these variables have a value other than empty and \`0\`.
autoindex|hsl:f|||off|Shows the list of files of a folder that has no index file.
autoindex_exact_size|hsl:f|||on|Shows the exact size of files in the list, not rounded.
autoindex_format|hsl:1||{html,json,jsonp,xml}|html|Form of the list of files.
autoindex_localtime|hsl:f|||off|Shows local times in the list of files instead of UTC.
break|silj:0||||Ends the rewrite rules here. The request stays in this location.
challenge|A|x||http-01|How the certificate authority checks that the domain is yours.
charset|hslj:1|||off|Names this character set in the header \`Content-Type\`.
charset_map|h:2b||||Table that changes one character set into another.
charset_types|hsl:+||||Types of content that get the character set, besides \`text/html\`.
chunked_transfer_encoding|hsl:f|||on|Allows answers in pieces with HTTP/1.1, when the length is not known.
client_body_buffer_size|hsl:1||s|8k/16k|Memory for the body of a request. A larger body goes to a temporary file.
client_body_early_read|hs:+||||Reads the body of the request at once after the header.
client_body_in_file_only|hsl:1||{clean,off,on}|off|Saves the body of every request in a file. For finding errors.
client_body_in_single_buffer|hsl:f|||off|Keeps the body of a request in one piece of memory.
client_body_temp_path|hsl:1234|||client_body_temp|Folder for the temporary files with bodies of requests. The numbers are levels of subfolders.
client_body_timeout|hsl:1||t|60s|How long nginx waits between two parts of the body of a request.
client_header_buffer_size|hs:1||s|1k|Memory for the header of a request. Larger headers use \`large_client_header_buffers\`.
client_header_timeout|hs:1||t|60s|How long a visitor may take to send the header of a request.
client_id|O|p|||Name of your application at the login service.
client_max_body_size|hsl:1||s|1m|Largest body of a request, for example an upload. Larger ones get the error 413. \`0\` means no limit.
client_secret|O|p|||Secret of your application at the login service.
common_name_in_csr|A:f?|x||off|Puts the first name also into the old field for the name of the certificate.
config_url|O|p|u|<issuer>/.well-known/openid-configuration|Address with the description of the login service.
connection_pool_size|hs:1||s|256/512|Memory that each connection gets at first. Rarely needed.
contact|A|x|u||Mail address or URL where the certificate authority can reach you.
cookie_name|O|p||NGX_OIDC_SESSION|Name of the cookie for the session.
create_full_put_path|hsl:f|||off|Creates missing folders for an upload with WebDAV.
daemon|m:f|||on|Runs in the background. In containers it is \`off\`.
dav_access|hsl:123|||user:rw|Permissions for files that WebDAV creates.
dav_methods|hsl:+|||off|Methods of WebDAV that are allowed, such as \`PUT\` and \`DELETE\`.
db_auth|lj|p|||
db_bind|hsl|p|a||
db_buffer_size|hsl|p|s|4k/8k|
db_cache|lj|p|||
db_connect_timeout|hsl|p|t|60s|
db_get|lj|p|||
db_name|lj|p|||
db_next_upstream|hsl|p||error timeout|
db_next_upstream_timeout|hsl|p|t|0|
db_next_upstream_tries|hsl|p|n|0|
db_pass|lj|p|||Group of database servers to ask.
db_read_timeout|hsl|p|t|60s|
db_send_timeout|hsl|p|t|60s|
db_socket_keepalive|hsl:f?|p||off|
db_ssl|hsl:f?|p||off|
db_ssl_certificate|hsl|p|f||
db_ssl_certificate_cache|hsl|p||off|
db_ssl_certificate_key|hsl|p|f||
db_ssl_ciphers|hsl|p||DEFAULT|
db_ssl_conf_command|hsl|p|||
db_ssl_crl|hsl|p|f||
db_ssl_key_log|hsl|p|f||
db_ssl_name|hsl|p|||
db_ssl_password_file|hsl|p|f||
db_ssl_protocols|hsl|p||TLSv1.2 TLSv1.3|
db_ssl_server_name|hsl:f?|p||off|
db_ssl_session_reuse|hsl:f?|p||on|
db_ssl_trusted_certificate|hsl|p|f||
db_ssl_verify|hsl:f?|p||off|
db_ssl_verify_depth|hsl|p|n|1|
db_type|u|p|||
db_var|slj|p|||
debug_connection|e:1||||Writes a very detailed log only for this address.
debug_points|m:1||{abort,stop}||For finding errors in nginx itself.
default_type|hsl:1|||text/plain|Type of content for files with an unknown ending.
deny|hslxST:1||||Keeps this address or network out. \`all\` means everyone.
directio|hsl:1||s|off|Reads files from this size on without the cache of the system.
directio_alignment|hsl:1||s|512|Step size for reading with \`directio\`.
disable_symlinks|hsl:12|||off|If nginx follows symbolic links.
early_hints|hsl:+||||Conditions for passing on early hints (103) to the visitor.
empty_gif|l:0||||Answers with a transparent picture of one pixel.
enforce_initial_report|G:f?|p||on|If the first report must arrive before nginx works.
env|m:1|||TZ|Keeps this environment variable, or sets it, for the workers.
error_log|mhslMNST:+|||logs/error.log error|File for errors, and from which level on they are written: \`debug\` to \`emerg\`.
error_log_tag|hsl|p|||Adds this field to each message in the error log.
error_page|hslj:#||||Page for these errors. \`=200\` after the codes changes the code of the answer.
etag|hsl:f|||on|Sends a mark for each file (\`ETag\`), so that browsers can ask if it changed.
events|m:0b||||How nginx handles connections.
expires|hslj:12||t|off|How long browsers can keep the answer. \`off\` adds nothing, \`max\` means ten years, \`-1\` means not at all.
external_account_key|A|x|||Key for an account that already exists at the certificate authority.
extra_auth_args|O|p|||More arguments for the login page.
f4f|l|p|||Turns on streaming of Adobe files (HDS) here.
f4f_buffer_size|hsl|p|s|512k|Memory for reading the index of Adobe streams.
fastcgi_allow_upstream|hsl|p|||
fastcgi_bind|hsl:12||a||
fastcgi_bind_dynamic|hsl:f?|p||off|
fastcgi_buffer_size|hsl:1||s|4k/8k|
fastcgi_buffering|hsl:f|||on|
fastcgi_buffers|hsl:2||ns|8 4k/8k|
fastcgi_busy_buffers_size|hsl:1||s|8k/16k|
fastcgi_cache|hsl:1|||off|
fastcgi_cache_background_update|hsl:f|||off|
fastcgi_cache_bypass|hsl:+||||
fastcgi_cache_key|hsl:1||||
fastcgi_cache_lock|hsl:f|||off|
fastcgi_cache_lock_age|hsl:1||t|5s|
fastcgi_cache_lock_timeout|hsl:1||t|5s|
fastcgi_cache_max_range_offset|hsl:1||n||
fastcgi_cache_methods|hsl:+|||GET HEAD|
fastcgi_cache_min_uses|hsl:1||n|1|
fastcgi_cache_path|h:#||||
fastcgi_cache_purge|hsl|p|||
fastcgi_cache_revalidate|hsl:f|||off|
fastcgi_cache_use_stale|hsl:+|||off|
fastcgi_cache_valid|hsl:+||ct*||
fastcgi_catch_stderr|hsl:1||||
fastcgi_connect_timeout|hsl:1||t|60s|
fastcgi_force_ranges|hsl:f|||off|
fastcgi_hide_header|hsl:1||||
fastcgi_ignore_client_abort|hsl:f|||off|
fastcgi_ignore_headers|hsl:+||||
fastcgi_index|hsl:1||||
fastcgi_intercept_errors|hsl:f|||off|
fastcgi_keep_conn|hsl:f|||off|
fastcgi_limit_rate|hsl:1|||0|
fastcgi_max_temp_file_size|hsl:1||s|1024m|
fastcgi_next_upstream|hsl:+|||error timeout|
fastcgi_next_upstream_timeout|hsl:1||t|0|
fastcgi_next_upstream_tries|hsl:1||n|0|
fastcgi_no_cache|hsl:+||||
fastcgi_param|hsl:23|||HTTP_HOST $host$is_request_port$request_port|
fastcgi_pass|lj:1||a||Passes the request to this FastCGI server, for example PHP-FPM.
fastcgi_pass_header|hsl:1||||
fastcgi_pass_request_body|hsl:f|||on|
fastcgi_pass_request_headers|hsl:f|||on|
fastcgi_read_timeout|hsl:1||t|60s|
fastcgi_request_buffering|hsl:f|||on|
fastcgi_request_dynamic|hsl:f?|p||off|
fastcgi_send_lowat|hsl:1||s|0|
fastcgi_send_timeout|hsl:1||t|60s|
fastcgi_socket_keepalive|hsl:f|||off|
fastcgi_socket_rcvbuf|hsl:1||s||
fastcgi_socket_sndbuf|hsl:1||s||
fastcgi_split_path_info|hsl:1||r||
fastcgi_store|hsl:1|||off|
fastcgi_store_access|hsl:123|||user:rw|
fastcgi_temp_file_write_size|hsl:1||s|8k/16k|
fastcgi_temp_path|hsl:1234|||fastcgi_temp|
flv|l:0||||Allows jumping to a place in FLV videos.
frontchannel_logout_uri|O|p|u||Path that the login service calls to log out.
geo|hS:12b||||Makes a variable from the address of the visitor.
geoip_city|hS:12||f||Database that gives the city of an address (old GeoIP format).
geoip_country|hS:12||f||Database that gives the country of an address (old GeoIP format).
geoip_org|hS:12||f||Database that gives the organization of an address (old GeoIP format).
geoip_proxy|h:1||||Proxies whose \`X-Forwarded-For\` counts for GeoIP.
geoip_proxy_recursive|h:f|||off|Skips all trusted proxies in \`X-Forwarded-For\`.
google_perftools_profiles|m:1||f||File for measurements with Google Perftools.
grpc_allow_upstream|hsl|p|a||
grpc_bind|hsl:12||a||
grpc_bind_dynamic|hsl:f?|p||off|
grpc_buffer_size|hsl:1||s|4k/8k|
grpc_connect_timeout|hsl:1||t|60s|
grpc_hide_header|hsl:1||||
grpc_ignore_headers|hsl:+||||
grpc_intercept_errors|hsl:f|||off|
grpc_next_upstream|hsl:+|||error timeout|
grpc_next_upstream_timeout|hsl:1||t|0|
grpc_next_upstream_tries|hsl:1||n|0|
grpc_pass|lj:1||a||Passes the request to this gRPC server.
grpc_pass_header|hsl:1||||
grpc_read_timeout|hsl:1||t|60s|
grpc_request_dynamic|hsl:f?|p||off|
grpc_send_timeout|hsl:1||t|60s|
grpc_set_header|hsl:2|||Content-Length $content_length|
grpc_socket_keepalive|hsl:f|||off|
grpc_socket_rcvbuf|hsl:1||s||
grpc_socket_sndbuf|hsl:1||s||
grpc_ssl_certificate|hsl:1||f||
grpc_ssl_certificate_cache|hsl:123|||off|
grpc_ssl_certificate_key|hsl:1||f||
grpc_ssl_ciphers|hsl:1|||DEFAULT|
grpc_ssl_conf_command|hsl:2||||
grpc_ssl_crl|hsl:1||f||
grpc_ssl_key_log|hsl|p|||
grpc_ssl_name|hsl:1|||host from grpc_pass|
grpc_ssl_password_file|hsl:1||f||
grpc_ssl_protocols|hsl:+|||TLSv1.2 TLSv1.3|
grpc_ssl_server_name|hsl:f|||off|
grpc_ssl_session_reuse|hsl:f|||on|
grpc_ssl_trusted_certificate|hsl:1||f||
grpc_ssl_verify|hsl:f|||off|
grpc_ssl_verify_depth|hsl:1||n|1|
gunzip|hsl:f|||off|Unpacks compressed answers for visitors that cannot read gzip.
gunzip_buffers|hsl:2||ns|32 4k/16 8k|Number and size of the buffers for unpacking.
gzip|hslj:f|||off|Compresses answers with gzip. This saves data.
gzip_buffers|hsl:2||ns|32 4k/16 8k|Number and size of the buffers for compressing.
gzip_comp_level|hsl:1|||1|How strongly to compress, from 1 (fast) to 9 (small). 4 to 6 is a good choice.
gzip_disable|hsl:+||r*||Browsers that get no compressed answers, as a regular expression.
gzip_http_version|hsl:1||{1.0,1.1}|1.1|Lowest version of HTTP that gets compressed answers.
gzip_min_length|hsl:1|||20|Compresses only answers of at least this size.
gzip_proxied|hsl:+|||off|When nginx compresses answers for requests that come through a proxy.
gzip_static|hsl:1||{always,off,on}|off|Sends a ready file with the ending \`.gz\` if there is one.
gzip_types|hsl:+|||text/html|Types of content to compress, besides \`text/html\`, which is always compressed.
gzip_vary|hsl:f|||off|Adds \`Vary: Accept-Encoding\`, so that caches keep both forms.
hash|uU:12||||Picks the server by this value, so that the same value always goes to the same server.
health_check|lT|p|||Checks again and again if the servers of the group answer.
health_check_timeout|ST|p|t|5s|How long a check of a server can take.
hls|l|p|||Turns on video streaming with HLS here.
hls_buffers|hsl|p|ns|8 2m|Number and size of the buffers for HLS.
hls_forward_args|hsl:f?|p||off|Passes arguments of the playlist on to its parts.
hls_fragment|hsl|p|t|5s|Length of one part of the video.
hls_mp4_buffer_size|hsl|p|s|512k|First size of the buffer for videos.
hls_mp4_max_buffer_size|hsl|p|s|10m|Largest size of the buffer for videos.
http|m:0b||||Everything about websites. The servers are inside.
http2|hs:f|||off|Turns on HTTP/2 for this server.
http2_body_preread_size|hs:1||s|64k|Memory for the start of the body with HTTP/2.
http2_chunk_size|hsl:1||s|8k|Largest piece of an answer with HTTP/2.
http2_idle_timeout|hs:1|o|t|3m|Old. Use \`keepalive_timeout\`.
http2_max_concurrent_pushes|hs:1|o|n|10|Old. Has no effect any more.
http2_max_concurrent_streams|hs:1||n|128|How many requests can run at the same time in one HTTP/2 connection.
http2_max_field_size|hs:1|o|s|4k|Old. Use \`large_client_header_buffers\`.
http2_max_header_size|hs:1|o|s|16k|Old. Use \`large_client_header_buffers\`.
http2_max_requests|hs:1|o|n|1000|Old. Use \`keepalive_requests\`.
http2_push|hsl:1|o|u|off|Old. Has no effect any more.
http2_push_preload|hsl:f|o||off|Old. Has no effect any more.
http2_recv_buffer_size|h:1||s|256k|Memory of each worker for receiving HTTP/2.
http2_recv_timeout|hs:1|o|t|30s|Old. Use \`client_header_timeout\`.
http3|hs:f|||on|Allows HTTP/3 for this server.
http3_hq|hs:f|||off|Allows a protocol that only tests of QUIC use.
http3_max_concurrent_streams|hs:1||n|128|How many requests can run at the same time in one HTTP/3 connection.
http3_stream_buffer_size|hs:1||s|64k|Memory for one HTTP/3 stream.
if|sl:+b||||Applies the rules inside only if the condition is true.
if_modified_since|hsl:1||{before,exact,off}|exact|How nginx compares the time of a file with the time that the browser has.
ignore_invalid_headers|hs:f|||on|Ignores header fields with names that are not allowed.
image_filter|l:123|||off|Checks, turns, resizes or crops pictures.
image_filter_buffer|hsl:1||s|1M|Largest picture that is read. Larger ones give the error 415.
image_filter_interlace|hsl:f|||off|Makes pictures that load step by step.
image_filter_jpeg_quality|hsl:1|||75|Quality of JPEG pictures, from 1 to 100.
image_filter_sharpen|hsl:1|||0|Makes pictures sharper, in percent.
image_filter_transparency|hsl:f|||on|Keeps transparent parts of pictures.
image_filter_webp_quality|hsl:1|||80|Quality of WebP pictures, from 1 to 100.
imap_auth|MN:+|||plain|Allowed kinds of login for IMAP.
imap_capabilities|MN:+|||IMAP4 IMAP4rev1 UIDPLUS|Abilities that nginx reports to IMAP programs.
imap_client_buffer|MN:1||s|4k/8k|Memory for IMAP commands.
include|*:1||||Reads another file here. \`*\` reads all that match.
index|hsl:+||f*|index.html|Files for the start page of a folder. The first one that exists is used.
internal|l:0||||Allows this location only for redirects inside nginx. Visitors get 404.
internal_redirect|sl|p|u||Goes on with this address inside nginx.
ip_hash|u:0||||Picks the server by the address of the visitor, so that a visitor stays on one server.
issuer|O|p|u||Address that names the login service exactly.
js_access|ljxST|x|||JavaScript function that decides about access.
js_body_filter|ljx|x|||JavaScript function that changes the content of answers.
js_content|ljx|x|||JavaScript function that makes the answer.
js_context_reuse|hslST|x|n|128|How many JavaScript environments nginx keeps for reuse.
js_engine|hslST|x|{njs,qjs}|njs|Which JavaScript engine to use.
js_fetch_buffer_size|hslST|x|s|16k|
js_fetch_ciphers|hslST|x||HIGH:!aNULL:!MD5|
js_fetch_conf_command|hslST|x|||
js_fetch_keepalive|hslST|x||0|
js_fetch_keepalive_requests|hslST|x|n|1000|
js_fetch_keepalive_time|hslST|x|t|1h|
js_fetch_keepalive_timeout|hslST|x|t|60s|
js_fetch_max_response_buffer_size|hslST|x|s|1m|
js_fetch_protocols|hslST|x||TLSv1.2 TLSv1.3|
js_fetch_proxy|hslST|x|u||
js_fetch_timeout|hslST|x|t|60s|
js_fetch_trusted_certificate|hslST|x|f||
js_fetch_verify|hslST:f?|x||on|
js_fetch_verify_depth|hslST|x|n|100|
js_filter|ST|x|||JavaScript function that changes the data of a connection.
js_header_filter|ljx|x|||JavaScript function that changes the header of answers.
js_import|hslST|x|||Loads a JavaScript module.
js_include|hS|o|f||Loads a JavaScript file. Old: use \`js_import\`.
js_load_http_native_module|m|x|||Loads a compiled module for JavaScript.
js_load_stream_native_module|m|x|||Loads a compiled module for JavaScript.
js_path|hslST|x|f||More folders for JavaScript modules.
js_periodic|lT|x|||Runs a JavaScript function again and again.
js_preload_object|hslST|x|||Loads data from a JSON file for JavaScript.
js_preread|ST|x|||JavaScript function that reads the first data of a connection.
js_set|hslST|x|||Makes a variable from a JavaScript function.
js_shared_dict_zone|hS|x|||Shared memory for data of JavaScript functions.
js_var|hslST|x|||Makes a variable that JavaScript can change.
json_max_depth|h:1||n|32|How deeply JSON can be nested.
json_set|h:3||||Saves a value from JSON text in a variable.
keepalive|u:12|||32 local|How many idle connections to the servers each worker keeps open.
keepalive_disable|hsl:12|||msie6|Browsers for which nginx does not keep connections open.
keepalive_min_timeout|hsl:1||t|0|Does not close idle connections earlier than this during a reload.
keepalive_requests|hslu:1||n|1000|How many requests one connection can serve before nginx closes it.
keepalive_time|hslu:1||t|1h|How long one connection can be used at most.
keepalive_timeout|hsl:12 u:1|||75s|How long an idle connection stays open. \`0\` closes it at once.
keyval|hS|p|||Makes a variable with a value from a table that the API can change.
keyval_zone|hS|p|||Shared memory for a table that the API can change.
large_client_header_buffers|hs:2||ns|4 8k|Number and size of the buffers for large headers of requests, for example with big cookies.
least_conn|uU:0||||Picks the server with the fewest open connections.
least_time|uU:12||||Picks the server that answers fastest and has few connections.
license_pending_token|G|p|f||What happens with a new license that arrives.
license_token|G|p|f|license.jwt|File with the license.
limit_conn|hslST:2||||How many connections each key can have at the same time, for example each address.
limit_conn_dry_run|hslST:f|||off|Only counts, but does not limit.
limit_conn_log_level|hslST:1||{error,info,notice,warn}|error|How important the messages about limited connections are.
limit_conn_status|hsl:1||c|503|Code of the answer for refused connections. The default is 503.
limit_conn_zone|hS:2||||Key and shared memory for counting connections.
limit_except|l:+b||||Limits the methods. The rules inside apply to all methods except the named ones.
limit_rate|hslj:1|||0|Sends at most this many bytes per second for each request.
limit_rate_after|hslj:1||s|0|Limits the speed only after this amount.
limit_req|hsl:123||||Limits how many requests come through. \`burst\` allows some more, \`nodelay\` answers them at once.
limit_req_dry_run|hsl:f|||off|Only counts, but does not limit.
limit_req_log_level|hsl:1||{error,info,notice,warn}|error|How important the messages about refused requests are.
limit_req_status|hsl:1||c|503|Code of the answer for refused requests. The default is 503.
limit_req_zone|h:3||||Key, shared memory and speed for limiting requests, for example \`rate=10r/s\`.
limit_zone|h|o|||Old form of \`limit_conn_zone\`.
lingering_close|hsl:1||{always,off,on}|on|If nginx still reads data of the visitor before it closes the connection.
lingering_time|hsl:1||t|30s|How long nginx reads more data at most before it closes.
lingering_timeout|hsl:1||t|5s|How long nginx waits for more data before it closes.
listen|sNT:+|||*:80 / *:8000|Address and port where this server waits for visitors.
load_module|m:1||f||Loads a module from a file.
location|sl:12b||||Rules for the addresses that match this path.
lock_file|m:1||f|logs/nginx.lock|Name for lock files. Most systems do not need it.
log_format|hS:#|||combined "..."|Describes a format for the access log.
log_not_found|hsl:f|||on|Writes missing files to the error log.
log_subrequest|hsl:f|||off|Writes requests inside nginx to the access log too.
logout_token_hint|O:f?|p||off|Sends the token also when logging out.
logout_uri|O|p|u||Path for logging out.
mail|m:0b||||Everything about mail. The servers are inside.
map|hS:2b||||Makes a variable whose value depends on another one. The table is in the braces.
map_hash_bucket_size|hS:1||s|32/64/128|Size of the entries in the tables of \`map\`.
map_hash_max_size|hS:1||s|2048|Size of the tables of \`map\`.
master_process|m:f|||on|If nginx starts worker processes. Only for developers.
match|hS:b?|p|||Rules for what a good answer to a check is.
max_errors|MN:1||n|5|After how many errors of the mail program nginx closes the connection.
max_headers|hs:1||n|1000|How many header lines a request can have.
max_ranges|hsl:1||n||How many parts of a file one request can ask for.
memcached_allow_upstream|hsl|p|||
memcached_bind|hsl:12||a||
memcached_bind_dynamic|hsl:f?|p||off|
memcached_buffer_size|hsl:1||s|4k/8k|
memcached_connect_timeout|hsl:1||t|60s|
memcached_gzip_flag|hsl:1||||
memcached_next_upstream|hsl:+|||error timeout|
memcached_next_upstream_timeout|hsl:1||t|0|
memcached_next_upstream_tries|hsl:1||n|0|
memcached_pass|lj:1||a||Gets the answer from this memcached server. The key is in \`$memcached_key\`.
memcached_read_timeout|hsl:1||t|60s|
memcached_send_timeout|hsl:1||t|60s|
memcached_socket_keepalive|hsl:f|||off|
merge_slashes|hs:f|||on|Makes one slash out of several in an address.
mgmt|m:b?|p|||Settings for the license and reports of NGINX Plus.
min_delete_depth|hsl:1||n|0|Lets \`DELETE\` remove files only from this depth of the path on.
mirror|hsl:1||u|off|Sends a copy of each request to this address. Its answer is ignored.
mirror_request_body|hsl:f|||on|Copies also the body of the request.
modern_browser|hsl:12||||From which version on a browser counts as modern.
modern_browser_value|hsl:1|||1|Value of \`$modern_browser\` for modern browsers.
mp4|l:0||||Allows jumping to a place in MP4 videos.
mp4_buffer_size|hsl:1||s|512K|First size of the buffer for MP4 files.
mp4_limit_rate|hsl|p||off|Limits the speed to that of the video.
mp4_limit_rate_after|hsl|p|t|60s|Limits the speed only after this much time of the video.
mp4_max_buffer_size|hsl:1||s|10M|Largest size of the buffer for MP4 files.
mp4_start_key_frame|hsl:f|||off|Starts videos always at a key frame.
mqtt|ST:f?|p||off|Turns on the MQTT protocol for this server.
mqtt_buffers|ST|p|ns|100 1k|Number and size of the buffers for MQTT.
mqtt_preread|ST:f?|p||off|Reads name and user from the first MQTT message.
mqtt_rewrite_buffer_size|T|o|s|4k/8k|Old. Use \`mqtt_buffers\`.
mqtt_set_connect|T|p|||Changes a field of the MQTT message that begins a connection.
msie_padding|hsl:f|||on|Makes error pages longer for old Internet Explorer.
msie_refresh|hsl:f|||off|Sends old Internet Explorer a page that loads the new address instead of a redirect.
multi_accept|e:f|||off|A worker takes all new connections at once.
ntlm|u|p|||Allows logins with NTLM through the proxy.
num_map|hS:b?|p|||Makes a variable whose value depends on a number.
oidc_provider|h:b?|p|||Describes a service for logging in with OpenID Connect.
open_file_cache|hsl:12|||off|Remembers open files, their sizes and times.
open_file_cache_errors|hsl:f|||off|Remembers also that a file is missing.
open_file_cache_min_uses|hsl:1||n|1|From how many uses on a file stays open in the cache.
open_file_cache_valid|hsl:1||t|60s|After what time the remembered files are checked again.
open_log_file_cache|hslST:1234|||off|Keeps log files open whose names contain variables.
otel_exporter|h:b?|x|||Where measurements for OpenTelemetry go.
otel_resource_attr|h|x|||Property of this service in OpenTelemetry.
otel_service_name|h|x||unknown_service:nginx|Name of this service in OpenTelemetry.
otel_span_attr|hsl|x|||Property of a step in the trace.
otel_span_name|hsl|x|||Name of a step in the trace.
otel_trace|hsl|x||off|Turns on tracing with OpenTelemetry.
otel_trace_context|hsl|x|{extract,ignore,inject,propagate}|ignore|How the IDs of a trace are read and passed on.
output_buffers|hsl:2||ns|2 32k|Number and size of the buffers for reading files.
override_charset|hslj:f|||off|Changes the character set also for answers from other servers that already name one.
pass|T:1||a||Hands the connection to another server block of this nginx.
pcre_jit|m:f|||off|Compiles regular expressions, which makes them faster.
perl|lx:1||||Perl function that makes the answer.
perl_modules|h:1||f||More folders for Perl modules.
perl_require|h:1||||Loads a Perl module.
perl_set|h:2||||Makes a variable from a Perl function.
pid|m:1||f|logs/nginx.pid|File with the number of the main process.
pkce|O|p|||Extra protection of the login.
pop3_auth|MN:+|||plain|Allowed kinds of login for POP3.
pop3_capabilities|MN:+|||TOP USER UIDL|Abilities that nginx reports to POP3 programs.
port_in_redirect|hsl:f|||on|Writes the port in redirects.
post_action|hslj:1||||Runs a request after the answer was sent. Not documented by nginx.
post_logout_uri|O|p|u||Where visitors go after logging out.
postpone_output|hsl:1||s|1460|Waits with sending until this many bytes are there.
preferred_chain|A|x|||Which chain of certificates to take, if there are several.
preread_buffer_size|ST:1||s|16k|Memory for the first data of a connection.
preread_timeout|ST:1||t|30s|How long nginx waits for the first data.
profile|A|x|||Kind of certificate to ask for.
protocol|N:1||{imap,pop3,smtp}||Kind of mail server: \`imap\`, \`pop3\` or \`smtp\`.
proxy|MN:f G||||Proxy for the reports.
proxy_allow_upstream|hsl|p|||
proxy_bind|hslST:12||a||
proxy_bind_dynamic|hslST:f?|p||off|
proxy_buffer|MN:1||s|4k/8k|
proxy_buffer_size|hslST:1||s|4k/8k|
proxy_buffering|hsl:f|||on|
proxy_buffers|hsl:2||ns|8 4k/8k|
proxy_busy_buffers_size|hsl:1||s|8k/16k|
proxy_cache|hsl:1|||off|
proxy_cache_background_update|hsl:f|||off|
proxy_cache_bypass|hsl:+||||
proxy_cache_convert_head|hsl:f|||on|
proxy_cache_key|hsl:1|||$scheme$proxy_host$request_uri|
proxy_cache_lock|hsl:f|||off|
proxy_cache_lock_age|hsl:1||t|5s|
proxy_cache_lock_timeout|hsl:1||t|5s|
proxy_cache_max_range_offset|hsl:1||n||
proxy_cache_methods|hsl:+|||GET HEAD|
proxy_cache_min_uses|hsl:1||n|1|
proxy_cache_path|h:#||||
proxy_cache_purge|hsl|p|||
proxy_cache_revalidate|hsl:f|||off|
proxy_cache_use_stale|hsl:+|||off|
proxy_cache_valid|hsl:+||ct*||
proxy_connect_timeout|hslST:1||t|60s|
proxy_cookie_domain|hsl:12|||off|
proxy_cookie_flags|hsl:1234|||off|
proxy_cookie_path|hsl:12|||off|
proxy_download_rate|ST:1|||0|
proxy_force_ranges|hsl:f|||off|
proxy_half_close|ST:f|||off|
proxy_headers_hash_bucket_size|hsl:1||s|64|
proxy_headers_hash_max_size|hsl:1||s|512|
proxy_hide_header|hsl:1||||
proxy_http_version|hsl:1||{1.0,1.1,2}|1.1|
proxy_ignore_client_abort|hsl:f|||off|
proxy_ignore_headers|hsl:+||||
proxy_intercept_errors|hsl:f|||off|
proxy_limit_rate|hsl:1|||0|
proxy_max_temp_file_size|hsl:1||s|1024m|
proxy_method|hsl:1||||
proxy_next_upstream|hsl:+ ST:f|||error timeout|
proxy_next_upstream_timeout|hslST:1||t|0|
proxy_next_upstream_tries|hslST:1||n|0|
proxy_no_cache|hsl:+||||
proxy_pass|ljxT:1||||Passes the request on to this server, and its answer back to the visitor.
proxy_pass_error_message|MN:f|||off|
proxy_pass_header|hsl:1||||
proxy_pass_request_body|hsl:f|||on|
proxy_pass_request_headers|hsl:f|||on|
proxy_pass_trailers|hsl:f|||off|
proxy_password|G|p|||
proxy_protocol|MNST:1||{off,on,v2}|off|
proxy_protocol_timeout|ST:1||t|30s|
proxy_read_timeout|hsl:1||t|60s|
proxy_redirect|hsl:12|||default|
proxy_request_buffering|hsl:f|||on|
proxy_request_dynamic|hsl:f?|p||off|
proxy_requests|ST:1||n|0|
proxy_responses|ST:1||n||
proxy_send_lowat|hsl:1||s|0|
proxy_send_timeout|hsl:1||t|60s|
proxy_session_drop|ST:f?|p||off|
proxy_set_body|hsl:1||||
proxy_set_header|hsl:2|||Host $proxy_host Connection close|
proxy_smtp_auth|MN:f|||off|
proxy_socket_keepalive|hslST:f|||off|
proxy_socket_rcvbuf|hslST:1||s||
proxy_socket_sndbuf|hslST:1||s||
proxy_ssl|ST:f|||off|
proxy_ssl_alpn|ST:+||||
proxy_ssl_certificate|hslST:1||f||
proxy_ssl_certificate_cache|hslST:123|||off|
proxy_ssl_certificate_key|hslST:1||f||
proxy_ssl_ciphers|hslST:1|||DEFAULT|
proxy_ssl_conf_command|hslST:2||||
proxy_ssl_crl|hslST:1||f||
proxy_ssl_key_log|hslST|p|||
proxy_ssl_name|hslST:1|||$proxy_host|
proxy_ssl_password_file|hslST:1||f||
proxy_ssl_protocols|hslST:+|||TLSv1.2 TLSv1.3|
proxy_ssl_server_name|hslST:f|||off|
proxy_ssl_session_reuse|hslST:f|||on|
proxy_ssl_trusted_certificate|hslST:1||f||
proxy_ssl_verify|hslST:f|||off|
proxy_ssl_verify_depth|hslST:1||n|1|
proxy_store|hsl:1|||off|
proxy_store_access|hsl:123|||user:rw|
proxy_temp_file_write_size|hsl:1||s|8k/16k|
proxy_temp_path|hsl:1234|||proxy_temp|
proxy_timeout|MNST:1||t|24h|
proxy_upload_rate|ST:1|||0|
proxy_username|G|p|||
queue|u|p|||How many requests can wait if no server is free.
quic_active_connection_id_limit|hs:1||n|2|How many IDs of a QUIC connection are kept.
quic_bpf|m:f|||off|Sends the packets of a connection to the right worker with eBPF (Linux).
quic_gso|hs:f|||off|Sends several packets at once.
quic_host_key|hs:1||f||File with a key that protects tokens of QUIC.
quic_retry|hs:f|||off|Checks the address of a visitor before the connection begins.
random|uU:012||||Picks a random server. \`two\` compares two random ones.
random_index|l:f|||off|Shows a random file of the folder as start page.
read_ahead|hsl:1||s|0|How much the system reads ahead from a file.
real_ip_header|hsl:1|||X-Real-IP|Header field with the real address of the visitor.
real_ip_recursive|hsl:f|||off|Skips all trusted proxies in the list and takes the last other address.
recursive_error_pages|hsl:f|||off|Allows several redirects by \`error_page\`, one after the other.
redirect_uri|O|p|u|/oidc_callback|Path where the login service sends visitors back to.
referer_hash_bucket_size|sl:1||s|64|Size of the entries in the table of \`valid_referers\`.
referer_hash_max_size|sl:1||s|2048|Size of the table of \`valid_referers\`.
request_pool_size|hs:1||s|4k|Memory that each request gets at first. Rarely needed.
reset_timedout_connection|hsl:f|||off|Cuts connections that took too long, which frees memory at once.
resolver|hsluMNSTU:+ G||||DNS servers for names that nginx looks up while it runs.
resolver_timeout|hsluMNSTU:1||t|30s|How long nginx waits for a name.
return|silj:12 T:1||||Ends the request with this code. With 301 and similar, an address follows, otherwise a text.
rewrite|silj:23||||Changes the address if it matches a regular expression.
rewrite_log|hsilj:f|||off|Writes the steps of rewrite rules to the error log, at the level \`notice\`.
root|hslj:1||f|html|Folder with the files. The whole path of the address is added to it.
satisfy|hsl:1||{all,any}|all|\`all\`: every kind of access check must agree. \`any\`: one is enough.
scgi_allow_upstream|hsl|p|||
scgi_bind|hsl:12||a||
scgi_bind_dynamic|hsl:f?|p||off|
scgi_buffer_size|hsl:1||s|4k/8k|
scgi_buffering|hsl:f|||on|
scgi_buffers|hsl:2||ns|8 4k/8k|
scgi_busy_buffers_size|hsl:1||s|8k/16k|
scgi_cache|hsl:1|||off|
scgi_cache_background_update|hsl:f|||off|
scgi_cache_bypass|hsl:+||||
scgi_cache_key|hsl:1||||
scgi_cache_lock|hsl:f|||off|
scgi_cache_lock_age|hsl:1||t|5s|
scgi_cache_lock_timeout|hsl:1||t|5s|
scgi_cache_max_range_offset|hsl:1||n||
scgi_cache_methods|hsl:+|||GET HEAD|
scgi_cache_min_uses|hsl:1||n|1|
scgi_cache_path|h:#||||
scgi_cache_purge|hsl|p|||
scgi_cache_revalidate|hsl:f|||off|
scgi_cache_use_stale|hsl:+|||off|
scgi_cache_valid|hsl:+||ct*||
scgi_connect_timeout|hsl:1||t|60s|
scgi_force_ranges|hsl:f|||off|
scgi_hide_header|hsl:1||||
scgi_ignore_client_abort|hsl:f|||off|
scgi_ignore_headers|hsl:+||||
scgi_intercept_errors|hsl:f|||off|
scgi_limit_rate|hsl:1|||0|
scgi_max_temp_file_size|hsl:1||s|1024m|
scgi_next_upstream|hsl:+|||error timeout|
scgi_next_upstream_timeout|hsl:1||t|0|
scgi_next_upstream_tries|hsl:1||n|0|
scgi_no_cache|hsl:+||||
scgi_param|hsl:23|||HTTP_HOST $host$is_request_port$request_port|
scgi_pass|lj:1||a||Passes the request to this SCGI server.
scgi_pass_header|hsl:1||||
scgi_pass_request_body|hsl:f|||on|
scgi_pass_request_headers|hsl:f|||on|
scgi_read_timeout|hsl:1||t|60s|
scgi_request_buffering|hsl:f|||on|
scgi_request_dynamic|hsl:f?|p||off|
scgi_send_timeout|hsl:1||t|60s|
scgi_socket_keepalive|hsl:f|||off|
scgi_socket_rcvbuf|hsl:1||s||
scgi_socket_sndbuf|hsl:1||s||
scgi_store|hsl:1|||off|
scgi_store_access|hsl:123|||user:rw|
scgi_temp_file_write_size|hsl:1||s|8k/16k|
scgi_temp_path|hsl:1234|||scgi_temp|
scope|O|p||openid|What the application asks the login service for.
secure_link|hsl:1||||Where the check value and the end time of a protected link are.
secure_link_md5|hsl:1||||Text whose MD5 value a protected link must contain.
secure_link_secret|hsl:1||||Secret word for protected links.
send_lowat|hsl:1||s|0|Waits until this many bytes can be sent at once.
send_timeout|hsl:1||t|60s|How long nginx waits between two parts of the answer until the visitor takes them.
sendfile|hslj:f|||off|Lets the system send files directly. This is fast.
sendfile_max_chunk|hsl:1||s|2m|Largest part of a file that is sent at once.
server|hMS:0b uU:+||||One website, or one address that nginx listens on.
server_name|sT:+ MN:1|||""|Names of this website. nginx picks the server by the name in the request.
server_name_in_redirect|hsl:f|||off|Writes the first \`server_name\` in redirects instead of the name in the request.
server_names_hash_bucket_size|hS:1||s|32/64/128|Size of the entries in the table of names. Make it larger if a name is very long.
server_names_hash_max_size|hS:1||s|512|Size of the table of names.
server_tokens|hsl:1|||on|Shows the version of nginx in the header \`Server\` and on error pages. \`off\` hides it.
session_log|hsl|p||off|Writes one line for each session to this log.
session_log_format|h|p||combined "..."|Describes a format for the log of sessions.
session_log_zone|h|p|||Log file and shared memory for sessions.
session_store|O|p|||Table that keeps the sessions.
session_sync_leeway|O|p|t|0|How long to wait until a session arrives from another nginx.
session_timeout|O|p|t|8h|After what time a session ends.
set|siljT:2||||Gives a variable a value.
set_real_ip_from|hslMNST:1||||Proxy or network whose information about the address of the visitor is trusted.
slice|hsl:1||s|0|Fetches and caches large files in parts of this size.
smtp_auth|MN:+|||plain login|Allowed kinds of login for SMTP.
smtp_capabilities|MN:+||||Abilities that nginx reports to SMTP programs.
smtp_client_buffer|MN:1||s|4k/8k|Memory for SMTP commands.
smtp_greeting_delay|MN:1||t|0|Waits before the greeting and refuses senders that do not wait. This stops some spam.
source_charset|hslj:1||||Character set that the content really has.
split_clients|hS:2b||||Gives visitors different values by percent, for example for A/B tests.
ssi|hslj:f|||off|Runs commands inside of pages (Server Side Includes).
ssi_last_modified|hsl:f|||off|Keeps the time of the original file for pages with SSI.
ssi_min_file_chunk|hsl:1|||1k|Smallest part of a page that is sent directly from the disk.
ssi_silent_errors|hsl:f|||off|Shows no message in the page if an SSI command fails.
ssi_types|hsl:+|||text/html|Types of content with SSI commands, besides \`text/html\`.
ssi_value_length|hsl:1|||256|Longest value in an SSI command.
ssl|hsMN:f?|o||off|Turns on TLS for this server. In \`http\` and \`stream\`, \`listen 443 ssl\` replaced it.
ssl_alpn|ST:+||||Protocols that this server offers in the TLS handshake.
ssl_buffer_size|hs:1||s|16k|Size of the pieces that TLS sends. Smaller ones make the start of a page faster.
ssl_certificate|hsMNST:1||f||File with the certificate, followed by the certificates between it and the root.
ssl_certificate_cache|hsST:123|||off|Remembers certificates whose file names contain variables.
ssl_certificate_compression|hsMNST:f|||off|Compresses the certificate with TLS 1.3.
ssl_certificate_key|hsMNST:1||f||File with the secret key of the certificate. Only \`root\` should be able to read it.
ssl_ciphers|hsMNST:1|||HIGH:!aNULL:!MD5|Allowed ciphers for TLS up to 1.2, written as for OpenSSL.
ssl_client_certificate|hsMNST:1||f||Certificate authorities that sign the certificates of visitors. Their names are sent to visitors.
ssl_conf_command|hsMNST:2||||Passes a setting directly to OpenSSL.
ssl_crl|hsMNST:1 OG||f||File with withdrawn certificates.
ssl_dhparam|hsMNST:1||f||File with parameters for old DHE ciphers.
ssl_early_data|hs:f|||off|Allows data in the first packet of TLS 1.3. It is faster, but attackers can repeat such requests.
ssl_ecdh_curve|hsMNST:1|||auto|Groups for exchanging keys, such as \`X25519\`.
ssl_ech_file|hsST:1||f||File for hiding the name of the website in the TLS handshake (ECH).
ssl_engine|m:1||||Hardware for TLS.
ssl_handshake_timeout|ST:1||t|60s|How long the TLS handshake can take.
ssl_key_log|hsST|p|||Writes the TLS keys to a file, for finding errors. Whoever has it can read the traffic.
ssl_object_cache_inheritable|m:f|||on|Uses certificates and keys again after a reload if their files did not change.
ssl_ocsp|hsST:1||{leaf,off,on}|off|Asks if the certificate of a visitor was withdrawn.
ssl_ocsp_cache|hsST:1|||off|Remembers the answers about certificates of visitors.
ssl_ocsp_responder|hsST:1||u||Address that answers whether a certificate was withdrawn.
ssl_password_file|hsMNST:1||f||File with the passwords of the secret keys.
ssl_prefer_server_ciphers|hsMNST:f|||off|The order of ciphers of the server counts, not that of the visitor.
ssl_preread|ST:f|||off|Reads the wanted name from the TLS handshake, without decrypting.
ssl_protocols|hsMNST:+|||TLSv1.2 TLSv1.3|Allowed versions of TLS. \`TLSv1.2 TLSv1.3\` is a good choice.
ssl_reject_handshake|hsST:f|||off|Refuses TLS connections to this server, for example for unknown names.
ssl_session_cache|hsMNST:12|||none|Remembers TLS sessions, so that returning visitors connect faster. \`shared\` is for all workers.
ssl_session_ticket_key|hsMNST:1||f||File with the key for session tickets. Several servers can share it.
ssl_session_tickets|hsMNST:f|||on|Lets visitors keep the TLS session themselves, in a ticket.
ssl_session_timeout|hsMNST:1||t|5m|How long a TLS session can be used again.
ssl_stapling|hsST:f|||off|Sends along the proof that the certificate was not withdrawn (OCSP).
ssl_stapling_file|hsST:1||f||File with the proof that the certificate was not withdrawn.
ssl_stapling_responder|hsST:1||u||Address that gives the proof that the certificate was not withdrawn.
ssl_stapling_verify|hsST:f|||off|Checks the proof that the certificate was not withdrawn.
ssl_trusted_certificate|hsMNST:1 AOG||f||Trusted certificate authorities. Their names are not sent to visitors.
ssl_verify|AG:f?|x||on|Checks the certificate of the server that nginx asks.
ssl_verify_client|hsMNST:1||{off,on,optional,optional_no_ca}|off|Asks visitors for a certificate. \`on\` demands it, \`optional\` only checks it if there is one.
ssl_verify_depth|hsMNST:1||n|1|How many certificates can be between that of the visitor and the root.
stall_threshold|e|p|t|1000ms|From what time on a slow step is reported.
starttls|MN:1||{off,on,only}|off|Allows mail programs to turn on TLS. \`only\` demands it.
state|uU|p|f||File that keeps the list of servers when the API changes it.
state_path|AG|x|f|acme_<issuer>|Folder for data that must survive a restart.
status|l|o|||Old page with numbers about nginx, or the code that a check expects.
status_format|hsl|o||json|Form of the numbers about nginx.
status_zone|Tslj|p|||Collects numbers about this server or location under this name.
sticky|u:#||||Keeps a visitor on the same server.
stream|m:0b||||Passes on TCP and UDP connections of all kinds. The servers are inside.
stub_status|sl:01||||Shows simple numbers here, such as open connections. Protect this location.
sub_filter|hsl:2||||Replaces a text in the answer with another one.
sub_filter_last_modified|hsl:f|||off|Keeps the time of the original file after replacing.
sub_filter_once|hsl:f|||on|Replaces only the first place. \`off\` replaces all.
sub_filter_types|hsl:+|||text/html|Types of content in which text is replaced, besides \`text/html\`.
subrequest_output_buffer_size|hsl:1||s|4k/8k|Memory for the answer of a request inside nginx.
tcp_nodelay|hslST:f|||on|Sends small packets at once.
tcp_nopush|hsl:f|||off|Sends full packets, together with \`sendfile\`.
thread_pool|m:23|||default threads=32 max_queue=65536|Threads for reading and sending files.
timeout|MN:1||t|60s|How long nginx waits before the connection to the mail server begins.
timer_resolution|m:1||||Reads the clock less often. Rarely needed.
try_files|sl:#||||Tries these files in order. The last entry is used if none exists: an address, a named location or a code.
tunnel_allow_upstream|hsl|p|||
tunnel_bind|hsl:12||a||
tunnel_bind_dynamic|hsl:f?|p||off|
tunnel_buffer_size|hsl:1||s|16k|
tunnel_connect_timeout|hsl:1||t|60s|
tunnel_next_upstream|hsl:+|||error timeout|
tunnel_next_upstream_timeout|hsl:1||t|0|
tunnel_next_upstream_tries|hsl:1||n|0|
tunnel_pass|slj:01||a||Allows \`CONNECT\` requests, so that nginx works as a forward proxy.
tunnel_read_timeout|hsl:1||t|60s|
tunnel_send_lowat|hsl:1||s|0|
tunnel_send_timeout|hsl:1||t|60s|
tunnel_socket_keepalive|hsl:f|||off|
tunnel_socket_rcvbuf|hsl:1||s||
tunnel_socket_sndbuf|hsl:1||s||
types|hsl:0b|||text/html html; image/gif gif; image/jpeg jpg|Table with the type of content for each ending of a file.
types_hash_bucket_size|hsl:1||s|64|Size of the entries in the table of types.
types_hash_max_size|hsl:1||s|1024|Size of the table of types.
underscores_in_headers|hs:f|||off|Allows \`_\` in the names of header fields of requests.
uninitialized_variable_warn|hsilj:f|||on|Warns in the log about variables without a value.
upstream|hS:1b||||A group of servers with a name. \`proxy_pass\` and similar can use the name.
upstream_conf|l|o|||Old page for changing groups of servers.
uri|A|x|u||Address of the ACME server, or of the page that a check asks for.
usage_report|G|p||endpoint=product.connect.nginx.com interval=1h|Where the reports go, and how often.
use|e:1||||How nginx waits for connections, such as \`epoll\`. nginx finds the best way itself.
user|m:12|||nobody nobody|User (and group) of the workers.
userid|hsl:1||{log,off,on,v1}|off|Gives visitors a cookie with a number.
userid_domain|hsl:1|||none|Domain of this cookie.
userid_expires|hsl:1||t|off|How long browsers keep this cookie.
userid_flags|hsl:123|||off|More properties of this cookie, such as \`secure\`.
userid_mark|hsl:1|||off|Sign that marks cookies of nginx.
userid_name|hsl:1|||uid|Name of this cookie.
userid_p3p|hsl:1|||none|Value of the old header \`P3P\`.
userid_path|hsl:1||f|/|Path of this cookie.
userid_service|hsl:1||n|IP address of the server|Number of this server in the cookie.
userinfo|O:f?|p||off|Also gets more details about the visitor.
uwsgi_allow_upstream|hsl|p|||
uwsgi_bind|hsl:12||a||
uwsgi_bind_dynamic|hsl:f?|p||off|
uwsgi_buffer_size|hsl:1||s|4k/8k|
uwsgi_buffering|hsl:f|||on|
uwsgi_buffers|hsl:2||ns|8 4k/8k|
uwsgi_busy_buffers_size|hsl:1||s|8k/16k|
uwsgi_cache|hsl:1|||off|
uwsgi_cache_background_update|hsl:1|||off|
uwsgi_cache_bypass|hsl:+||||
uwsgi_cache_key|hsl:1||||
uwsgi_cache_lock|hsl:f|||off|
uwsgi_cache_lock_age|hsl:1||t|5s|
uwsgi_cache_lock_timeout|hsl:1||t|5s|
uwsgi_cache_max_range_offset|hsl:1||n||
uwsgi_cache_methods|hsl:+|||GET HEAD|
uwsgi_cache_min_uses|hsl:1||n|1|
uwsgi_cache_path|h:#||||
uwsgi_cache_purge|hsl|p|||
uwsgi_cache_revalidate|hsl:f|||off|
uwsgi_cache_use_stale|hsl:+|||off|
uwsgi_cache_valid|hsl:+||ct*||
uwsgi_connect_timeout|hsl:1||t|60s|
uwsgi_force_ranges|hsl:f|||off|
uwsgi_hide_header|hsl:1||||
uwsgi_ignore_client_abort|hsl:f|||off|
uwsgi_ignore_headers|hsl:+||||
uwsgi_intercept_errors|hsl:f|||off|
uwsgi_limit_rate|hsl:1|||0|
uwsgi_max_temp_file_size|hsl:1||s|1024m|
uwsgi_modifier1|hsl:1||n|0|
uwsgi_modifier2|hsl:1||n|0|
uwsgi_next_upstream|hsl:+|||error timeout|
uwsgi_next_upstream_timeout|hsl:1||t|0|
uwsgi_next_upstream_tries|hsl:1||n|0|
uwsgi_no_cache|hsl:+||||
uwsgi_param|hsl:23|||HTTP_HOST $host$is_request_port$request_port|
uwsgi_pass|lj:1||||Passes the request to this uwsgi server, for example a Python application.
uwsgi_pass_header|hsl:1||||
uwsgi_pass_request_body|hsl:f|||on|
uwsgi_pass_request_headers|hsl:f|||on|
uwsgi_read_timeout|hsl:1||t|60s|
uwsgi_request_buffering|hsl:f|||on|
uwsgi_request_dynamic|hsl:f?|p||off|
uwsgi_send_timeout|hsl:1||t|60s|
uwsgi_socket_keepalive|hsl:f|||off|
uwsgi_socket_rcvbuf|hsl:1||s||
uwsgi_socket_sndbuf|hsl:1||s||
uwsgi_ssl_certificate|hsl:1||f||
uwsgi_ssl_certificate_cache|hsl:123|||off|
uwsgi_ssl_certificate_key|hsl:1||f||
uwsgi_ssl_ciphers|hsl:1|||DEFAULT|
uwsgi_ssl_conf_command|hsl:2||||
uwsgi_ssl_crl|hsl:1||f||
uwsgi_ssl_key_log|hsl|p|||
uwsgi_ssl_name|hsl:1|||host from uwsgi_pass|
uwsgi_ssl_password_file|hsl:1||f||
uwsgi_ssl_protocols|hsl:+|||TLSv1.2 TLSv1.3|
uwsgi_ssl_server_name|hsl:f|||off|
uwsgi_ssl_session_reuse|hsl:f|||on|
uwsgi_ssl_trusted_certificate|hsl:1||f||
uwsgi_ssl_verify|hsl:f|||off|
uwsgi_ssl_verify_depth|hsl:1||n|1|
uwsgi_store|hsl:1|||off|
uwsgi_store_access|hsl:123|||user:rw|
uwsgi_temp_file_write_size|hsl:1||s|8k/16k|
uwsgi_temp_path|hsl:1234|||uwsgi_temp|
valid_referers|sl:+||||Pages that can link here. For all others, \`$invalid_referer\` is set.
variables_hash_bucket_size|hS:1||s|64|Size of the entries in the table of variables.
variables_hash_max_size|hS:1||s|1024|Size of the table of variables.
worker_aio_requests|e:1||n|32|How many file operations a worker can run at the same time.
worker_connections|e:1||n|512|How many connections each worker can have at the same time.
worker_cpu_affinity|m:+||||Binds workers to processors.
worker_priority|m:1||n|0|Priority of the workers, as with \`nice\`.
worker_processes|m:1||n|1|How many workers run. \`auto\` starts one for each processor.
worker_rlimit_core|m:1||s||Largest memory image after a crash.
worker_rlimit_nofile|m:1||n||How many files a worker can have open. Connections count too.
worker_shutdown_timeout|m:1||t||After this time, old workers end even if connections are still open.
working_directory|m:1||f||Working folder of the workers.
xclient|MN:f|||on|Tells the SMTP server the address of the real sender.
xml_entities|hsl:1||f||File with names for signs in XML.
xml_external_entities|hsl:f|||off|Allows XML files to load other files.
xslt_last_modified|hsl:f|||off|Keeps the time of the original file after a change with XSLT.
xslt_param|hsl:2||||Gives an XSLT stylesheet a value, as XPath.
xslt_string_param|hsl:2||||Gives an XSLT stylesheet a text.
xslt_stylesheet|l:+||||Changes XML with this stylesheet.
xslt_types|hsl:+|||text/xml|Types of content to change with XSLT, besides \`text/xml\`.
zone|uU:12||||Shared memory, so that all workers know the state of the servers.
zone_sync|T|p|||Shares memory with the other nginx servers of a cluster.
zone_sync_buffers|ST|p|ns|8 4k/8k|
zone_sync_connect_retry_interval|ST|p|t|1s|
zone_sync_connect_timeout|ST|p|t|5s|
zone_sync_interval|ST|p|t|1s|
zone_sync_recv_buffer_size|ST|p|s|4k/8k|
zone_sync_server|T|p|a||Address of another nginx of the cluster.
zone_sync_ssl|ST:f?|p||off|
zone_sync_ssl_certificate|ST|p|f||
zone_sync_ssl_certificate_key|ST|p|f||
zone_sync_ssl_ciphers|ST|p||DEFAULT|
zone_sync_ssl_conf_command|ST|p|||
zone_sync_ssl_crl|ST|p|f||
zone_sync_ssl_name|ST|p||host from zone_sync_server|
zone_sync_ssl_password_file|ST|p|f||
zone_sync_ssl_protocols|ST|p||TLSv1.2 TLSv1.3|
zone_sync_ssl_server_name|ST:f?|p||off|
zone_sync_ssl_trusted_certificate|ST|p|f||
zone_sync_ssl_verify|ST:f?|p||off|
zone_sync_ssl_verify_depth|ST|p|n|1|
zone_sync_timeout|ST|p|t|5s|`;

const SHARED = `auth|Password for {w}.
bind|Own address from which the connection to {w} starts.
bind_dynamic|Uses \`bind\` again for each try.
buffer_size|Memory for the first part of the answer of {w}, which contains the header.
buffer|Memory for passing on data.
cache|Saves answers of {w} in this cache. \`off\` turns it off.
connect_timeout|How long nginx waits until the connection to {w} is open.
get|Key to look up.
name|Name of the database.
next_upstream|In which cases the next server of the group is tried.
next_upstream_timeout|How long nginx tries other servers at most. \`0\` means no limit.
next_upstream_tries|How many servers nginx tries at most. \`0\` means no limit.
read_timeout|How long nginx waits between two parts of the answer of {w}. After that comes the error 504.
send_timeout|How long nginx waits between two parts of the request until {w} takes them.
timeout|How long nginx waits between two parts of data.
socket_keepalive|Checks idle connections to {w} with TCP packets.
ssl|Uses TLS for {w}.
ssl_certificate|Certificate with which nginx logs in at {w}.
ssl_certificate_cache|Remembers certificates whose file names contain variables.
ssl_certificate_key|Secret key of the certificate for {w}.
ssl_ciphers|Allowed ciphers for the connection to {w}.
ciphers|Allowed ciphers for HTTPS requests.
ssl_conf_command|Passes a setting for {w} directly to OpenSSL.
conf_command|Passes a setting directly to OpenSSL.
ssl_crl|File with withdrawn certificates for checking {w}.
ssl_key_log|Writes the TLS keys to a file, for finding errors. Whoever has it can read the traffic.
ssl_name|Name that must be in the certificate of {w}.
ssl_password_file|File with the passwords of the secret keys.
ssl_protocols|Allowed versions of TLS for {w}.
protocols|Allowed versions of TLS.
ssl_server_name|Sends the name in the TLS handshake (SNI). Needed if {w} has several websites.
ssl_session_reuse|Uses TLS sessions with {w} again.
ssl_trusted_certificate|Trusted certificate authorities for checking {w}.
trusted_certificate|Trusted certificate authorities.
ssl_verify|Checks the certificate of {w}. The default is \`off\`.
verify|Checks the certificate.
ssl_verify_depth|How many certificates can be between that of {w} and the root.
verify_depth|How many certificates can be up to the root.
ssl_alpn|Protocols that nginx offers {w} in the TLS handshake.
type|Kind of the database.
var|Variable with a value from the database.
allow_upstream|To which servers nginx can connect.
buffering|Collects the answer of {w} first and then sends it. \`off\` passes each part on at once, for example for live data.
buffers|Number and size of the buffers for the answer of {w}, for each request.
busy_buffers_size|How much of the buffers can be sent to the visitor while the answer still arrives.
cache_background_update|Renews an old entry in the background, while visitors still get the old one.
cache_bypass|If one of these values is not empty and not \`0\`, nginx does not answer from the cache.
cache_key|Text by which an answer is found in the cache.
cache_lock|Lets only one request at a time fill a new entry of the cache. The others wait.
cache_lock_age|After this time, another request can go to {w} to fill the entry.
cache_lock_timeout|How long other requests wait for the entry.
cache_max_range_offset|Does not cache requests for a part of a file after this place.
cache_methods|Methods whose answers are saved.
cache_min_uses|After how many requests an answer is saved.
cache_path|Folder, name and size of a cache. \`keys_zone\` gives the name, \`inactive\` removes unused entries.
cache_purge|Conditions for removing an entry from the cache.
cache_revalidate|Asks {w} only if an old entry changed.
cache_use_stale|In which cases visitors get an old entry of the cache.
cache_valid|How long answers with these codes are kept.
cache_convert_head|Changes \`HEAD\` to \`GET\` for the cache.
catch_stderr|Counts an answer as wrong if this text is in its errors.
force_ranges|Allows requests for parts of a file, whatever {w} says.
hide_header|Does not pass this header field of the answer on to the visitor.
ignore_client_abort|Keeps the connection to {w} open when the visitor leaves.
ignore_headers|Ignores these header fields of {w}, for example for the cache.
index|File name that is added to addresses that end with a slash.
intercept_errors|Uses your own \`error_page\` for errors of {w}.
keep_conn|Keeps the connection to {w} open.
limit_rate|How many bytes per second nginx reads from {w}.
max_temp_file_size|How much of an answer can be saved in a temporary file.
no_cache|If one of these values is not empty and not \`0\`, the answer is not saved.
param|Gives {w} a value.
pass_header|Passes a header field on that nginx hides otherwise.
pass_request_body|Passes the body of the request on.
pass_request_headers|Passes the header of the request on.
pass_trailers|Passes fields after the content on.
request_buffering|Reads the whole body of the request first and then sends it. \`off\` sends it at once, for example for large uploads.
request_dynamic|Makes a new request for each server that is tried.
send_lowat|Waits until this many bytes can be sent at once.
socket_rcvbuf|Memory of the system for receiving from {w}.
socket_sndbuf|Memory of the system for sending to {w}.
split_path_info|Regular expression that divides the path into script and rest.
store|Saves answers as files. They stay until you delete them.
store_access|Permissions of the saved files.
temp_file_write_size|How much is written to a temporary file at once.
temp_path|Folder for temporary files. The numbers are levels of subfolders.
gzip_flag|Bit that says that a value is compressed.
max_response_buffer_size|Largest answer.
proxy|Proxy for requests.
keepalive|How many idle connections stay open.
keepalive_requests|How many requests one connection can serve.
keepalive_time|How long one connection can be used.
keepalive_timeout|How long an idle connection stays open.
set_header|Sets a header field of the request to {w}.
set_body|Replaces the body of the request to {w}.
cookie_domain|Changes the domain in cookies of {w}.
cookie_flags|Adds or removes properties of cookies of {w}, such as \`secure\`.
cookie_path|Changes the path in cookies of {w}.
headers_hash_bucket_size|Size of the entries in the table of header fields.
headers_hash_max_size|Size of the table of header fields.
http_version|Version of HTTP for {w}.
method|Method of the request to {w}.
redirect|Changes the address in redirects of {w}, so that they lead to this nginx.
modifier1|First number in the header of uwsgi.
modifier2|Second number in the header of uwsgi.
pass_error_message|Passes error messages of the mail server on.
protocol|Tells {w} the address of the visitor with the PROXY protocol.
protocol_timeout|How long nginx waits for the header of the PROXY protocol.
smtp_auth|Logs in at the mail server.
username|User name for the proxy.
password|Password for the proxy.
download_rate|How many bytes per second nginx reads from {w}.
upload_rate|How many bytes per second nginx reads from the visitor.
half_close|Closes each direction of a connection by itself.
requests|After how many packets a UDP session ends.
responses|How many packets {w} answers to one packet of the visitor (UDP).
session_drop|Ends connections to servers that were removed or do not work.
connect_retry_interval|How long nginx waits before it tries to connect again.
interval|How often changes are sent.
recv_buffer_size|Memory for receiving changes.`;

const NAMES = `acme_certificate|Certificate from the ACME module.
acme_certificate_key|Secret key from the ACME module.
jwt_payload|Content of the token.
modern_browser|Value of \`modern_browser_value\` if the browser is modern.
ancient_browser|Value of \`ancient_browser_value\` if the browser is old.
msie|\`1\` for Internet Explorer.
args|Everything after the \`?\` of the address.
binary_remote_addr|Address of the visitor in short form, for counting.
body_bytes_sent|Bytes of the content that were sent.
bytes_sent|All bytes that were sent.
bytes_received|Bytes that arrived from the visitor.
connection|Number of the connection.
connection_requests|How many requests this connection had.
connection_time|Age of the connection in seconds.
content_length|Size of the body of the request.
content_type|Type of the body of the request.
document_root|Folder from \`root\` or \`alias\`.
document_uri|Same as \`$uri\`.
host|Name of the website from the request, without the port.
hostname|Name of this computer.
https|\`on\` with TLS, otherwise empty.
is_args|\`?\` if the address has arguments, otherwise empty.
is_request_port|\`:\` if the request names a port, otherwise empty.
limit_rate|Speed limit of this answer.
msec|Time now in seconds, with milliseconds.
nginx_version|Version of nginx.
pid|Number of the worker process.
pipe|\`p\` if the request was sent before the last answer arrived.
proxy_protocol_addr|Address of the visitor from the PROXY protocol.
proxy_protocol_port|Port of the visitor from the PROXY protocol.
proxy_protocol_server_addr|Address of the server from the PROXY protocol.
proxy_protocol_server_port|Port of the server from the PROXY protocol.
query_string|Same as \`$args\`.
realpath_root|Folder of the website, without symbolic links.
remote_addr|Address of the visitor, or of the last proxy.
remote_port|Port of the visitor.
remote_user|User name from \`auth_basic\`.
request|First line of the request, such as \`GET / HTTP/1.1\`.
request_body|Body of the request.
request_body_file|Temporary file with the body of the request.
request_completion|\`OK\` if the request was finished.
request_filename|Full path of the wanted file.
request_id|Random ID of the request.
request_length|Size of the request.
request_method|Method, such as \`GET\` or \`POST\`.
request_port|Port from the request.
request_time|How long the request took, in seconds.
request_uri|Whole address as the visitor sent it, with arguments.
scheme|\`http\` or \`https\`.
server_addr|Own address that took the request.
server_name|First name of the server that took the request.
server_port|Own port that took the request.
server_protocol|Version of HTTP, such as \`HTTP/2.0\`.
status|Code of the answer.
tcpinfo_rtt|Time for a packet there and back.
tcpinfo_rttvar|How much this time changes.
tcpinfo_snd_cwnd|How many packets TCP sends at once.
tcpinfo_rcv_space|Space for receiving.
time_iso8601|Local time, such as \`2026-01-31T12:00:00+00:00\`.
time_iso8601_ms|Local time with milliseconds.
time_local|Local time in the usual form of logs.
uri|Path of the address now, decoded and without arguments. Rewrites change it.
fastcgi_script_name|Path of the script.
fastcgi_path_info|Part of the path after the script.
geoip_country_code|Country with two letters.
geoip_country_code3|Country with three letters.
geoip_country_name|Name of the country.
geoip_area_code|Telephone area (USA).
geoip_city_continent_code|Continent with two letters.
geoip_city_country_code|Country with two letters.
geoip_city_country_code3|Country with three letters.
geoip_city_country_name|Name of the country.
geoip_dma_code|Region for media (USA).
geoip_latitude|Latitude.
geoip_longitude|Longitude.
geoip_region|Code of the region.
geoip_region_name|Name of the region.
geoip_city|Name of the city.
geoip_postal_code|Postal code.
geoip_org|Name of the organization.
gzip_ratio|How much gzip saved.
limit_conn_status|Result of \`limit_conn\`, such as \`PASSED\`.
limit_req_status|Result of \`limit_req\`, such as \`PASSED\`.
memcached_key|Key for \`memcached_pass\`.
oidc_id_token|ID token of the login.
oidc_access_token|Access token of the login.
oidc_userinfo|Details about the logged-in visitor.
proxy_host|Name and port from \`proxy_pass\`.
proxy_port|Port from \`proxy_pass\`.
proxy_add_x_forwarded_for|The header \`X-Forwarded-For\` of the request, plus the address of the visitor.
proxy_internal_body_length|Length of the body that is sent on.
proxy_protocol_tlv_aws_vpce_id|Endpoint in the cloud of Amazon.
proxy_protocol_tlv_azure_pel_id|Endpoint in the cloud of Microsoft.
proxy_protocol_tlv_gcp_conn_id|Connection in the cloud of Google.
realip_remote_addr|Address before \`real_ip_header\` changed it.
realip_remote_port|Port before \`real_ip_header\` changed it.
invalid_referer|\`1\` if the visitor comes from a page that \`valid_referers\` does not name.
secure_link|Empty for a wrong link, \`0\` for an old one, \`1\` for a good one.
secure_link_expires|End time of the link.
session_log_id|ID of the session.
session_log_binary_id|ID of the session in binary form.
slice_range|Part of the file that is fetched.
date_local|Local time.
date_gmt|Time in UTC.
ssl_alpn_protocol|Protocol from the TLS handshake.
ssl_cipher|Cipher of the connection.
ssl_ciphers|Ciphers that the visitor knows.
ssl_client_escaped_cert|Certificate of the visitor, written for addresses.
ssl_client_cert|Certificate of the visitor. Old: use \`$ssl_client_escaped_cert\`.
ssl_client_fingerprint|Fingerprint (SHA-1) of the certificate of the visitor.
ssl_client_i_dn|Who signed the certificate of the visitor.
ssl_client_i_dn_legacy|Who signed the certificate of the visitor, in the old form.
ssl_client_raw_cert|Certificate of the visitor as it arrived.
ssl_client_s_dn|Name in the certificate of the visitor.
ssl_client_s_dn_legacy|Name in the certificate of the visitor, in the old form.
ssl_client_serial|Serial number of the certificate of the visitor.
ssl_client_sigalg|Signature of the certificate of the visitor.
ssl_client_v_end|End date of the certificate of the visitor.
ssl_client_v_remain|Days until the certificate of the visitor ends.
ssl_client_v_start|Start date of the certificate of the visitor.
ssl_client_verify|Result of the check of the certificate: \`SUCCESS\`, \`FAILED:…\` or \`NONE\`.
ssl_curve|Group for the key exchange.
ssl_curves|Groups that the visitor knows.
ssl_early_data|\`1\` if the data came early (TLS 1.3).
ssl_ech_outer_server_name|Public name with a hidden handshake (ECH).
ssl_ech_status|Result of the hidden handshake (ECH).
ssl_protocol|Version of TLS.
ssl_server_name|Name from the TLS handshake (SNI).
ssl_session_id|ID of the TLS session.
ssl_session_reused|\`r\` if a TLS session was used again.
ssl_sigalg|Signature of the certificate of the server.
ssl_sigalgs|Signatures that the visitor knows.
connections_active|Open connections.
connections_reading|Connections where nginx reads the request.
connections_writing|Connections where nginx sends the answer.
connections_waiting|Idle connections.
upstream_addr|Address of the server behind nginx that answered.
upstream_bytes_received|Bytes from the server behind nginx.
upstream_bytes_sent|Bytes to the server behind nginx.
upstream_cache_status|What the cache did: \`HIT\`, \`MISS\`, \`BYPASS\`, \`EXPIRED\`, \`STALE\` and more.
upstream_connect_time|Time until the connection to the server behind nginx was open.
upstream_header_time|Time until the header arrived from the server behind nginx.
upstream_last_addr|Address of the last server that was picked.
upstream_last_server_name|Name of the last server that was picked.
upstream_queue_time|Time that the request waited for a free server.
upstream_response_length|Size of the answer of the server behind nginx.
upstream_response_time|How long the server behind nginx took, in seconds.
upstream_status|Code of the answer of the server behind nginx.
upstream_first_byte_time|Time until the first byte arrived.
upstream_session_time|Length of the session with the server behind nginx.
uid_got|Cookie of \`userid\` that the visitor sent.
uid_reset|If set, visitors get a new cookie of \`userid\`.
uid_set|Cookie of \`userid\` that nginx sent.
http2|\`h2\` with HTTP/2, otherwise empty.
http3|\`h3\` with HTTP/3, otherwise empty.
otel_trace_id|ID of the trace.
otel_span_id|ID of the step in the trace.
otel_parent_id|ID of the step before.
otel_parent_sampled|If the step before was saved.
protocol|\`TCP\` or \`UDP\`.
session_time|Length of the session in seconds.
mqtt_preread_clientid|Name of the MQTT device.
mqtt_preread_username|User of the MQTT device.
ssl_preread_protocol|Highest version of TLS that the visitor knows.
ssl_preread_server_name|Name that the visitor wants, from the TLS handshake.
ssl_preread_alpn_protocols|Protocols that the visitor offers.`;

const pairs = (text: string) => new Map(text.split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));
const shared = pairs(SHARED);

export const DIRECTIVES = new Map<string, Directive>(ROWS.split('\n').map(line => {
  const [name, places, kind, type, usual, own] = line.split('|');
  const family = Object.keys(FAMILY).find(f => name.startsWith(`${f}_`)) ?? '';
  const text = own || (shared.get(name.slice(family.length + 1)) ?? '').replaceAll('{w}', FAMILY[family]);
  return [name, { name, places: places.split(' ').map(p => { const [a, b = '?'] = p.split(':'); return { in: a, args: b }; }), kind, type, usual, text: text[0].toUpperCase() + text.slice(1) }];
}));

export const VARIABLES = pairs(NAMES);

/** Variables whose name ends with a name of your choice. */
export const VARIABLE_GROUPS: [string, (name: string) => string][] = [
  ['upstream_http_', n => `Header field \`${header(n)}\` of the answer of the server behind nginx.`],
  ['upstream_trailer_', n => `Field \`${header(n)}\` after the answer of the server behind nginx.`],
  ['upstream_cookie_', n => `Cookie \`${n}\` from the server behind nginx.`],
  ['sent_http_', n => `Header field \`${header(n)}\` of the answer.`],
  ['sent_trailer_', n => `Field \`${header(n)}\` after the answer.`],
  ['http_', n => `Header field \`${header(n)}\` of the request.`],
  ['arg_', n => `Argument \`${n}\` of the address.`],
  ['cookie_', n => `Cookie \`${n}\` of the visitor.`],
  ['jwt_header_', n => `Header field \`${n}\` of the token.`],
  ['jwt_claim_', n => `Claim \`${n}\` of the token.`],
  ['oidc_claim_', n => `Claim \`${n}\` of the login.`],
  ['proxy_protocol_tlv_', n => `Field \`${n}\` of the PROXY protocol.`],
];
const header = (n: string) => n.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-');

/** Codes of answers that often are in a configuration. */
export const CODES: Record<string, string> = {
  200: 'OK', 204: 'no content', 206: 'part of a file', 301: 'moved for good', 302: 'moved for now', 303: 'see another page', 304: 'not changed', 307: 'moved for now, same method', 308: 'moved for good, same method',
  400: 'bad request', 401: 'login needed', 403: 'forbidden', 404: 'not found', 405: 'method not allowed', 408: 'request took too long', 410: 'gone', 411: 'length needed', 412: 'condition not met', 413: 'body too large', 414: 'address too long', 415: 'type not supported', 416: 'range not possible', 418: 'I am a teapot', 421: 'wrong server', 425: 'too early', 429: 'too many requests', 431: 'header too large',
  444: 'nginx closes the connection without an answer', 494: 'header too large', 495: 'bad certificate of the visitor', 496: 'no certificate of the visitor', 497: 'HTTP on a port for HTTPS', 499: 'the visitor left',
  500: 'error in the server', 501: 'not supported', 502: 'bad answer from the server behind nginx', 503: 'service not available', 504: 'the server behind nginx took too long', 505: 'version of HTTP not supported', 507: 'no space',
};

/** Parameters of `listen`, `server` in `upstream` and other directives. A `=` at the end: a value follows. */
export const PARAMS: Record<string, Record<string, string>> = {
  listen: {
    default_server: 'This server answers requests whose name fits no other server.', default: 'Old form of `default_server`.', ssl: 'Uses TLS (HTTPS) on this port.', http2: 'Allows HTTP/2. Old: use `http2 on;`.', quic: 'Allows HTTP/3 over QUIC.', udp: 'Uses UDP instead of TCP.', proxy_protocol: 'Expects the PROXY protocol, which tells the address of the visitor.',
    'setfib=': 'Routing table (FreeBSD).', 'fastopen=': 'Queue for TCP Fast Open.', 'backlog=': 'How many new connections can wait.', 'rcvbuf=': 'Memory for receiving.', 'sndbuf=': 'Memory for sending.', 'accept_filter=': 'Filter for new connections (BSD).', deferred: 'Wakes nginx only when data arrives (Linux).', bind: 'Opens this address by itself.', 'ipv6only=': 'If the port takes only IPv6. The default is `on`.', reuseport: 'Gives each worker its own socket.', multipath: 'Allows Multipath TCP (Linux).', 'so_keepalive=': 'Checks idle connections with TCP packets.',
  },
  server: {
    'weight=': 'Share of the requests. The default is 1.', 'max_conns=': 'How many connections this server gets at most.', 'max_fails=': 'After how many errors the server counts as down. `0` turns this off.', 'fail_timeout=': 'Time for counting the errors, and for the pause after them.', backup: 'Is only used if the others are down.', down: 'Is not used.', resolve: 'Follows changes of the address in DNS.', 'service=': 'Name of a service in DNS (SRV).', 'route=': 'Name of the server for `sticky`.', drain: 'Gets only visitors that it already has.', 'slow_start=': 'Gets its full share only after this time (NGINX Plus).',
  },
  cache_path: {
    'levels=': 'Depth of the subfolders.', 'use_temp_path=': 'If files are written to the temporary folder first.', 'keys_zone=': 'Name of the cache and memory for its keys. 1 MB holds about 8,000 keys.', 'inactive=': 'Removes entries that nobody asked for in this time.', 'max_size=': 'Largest size of the cache.', 'min_free=': 'Free space that must stay on the disk.', 'manager_files=': 'How many files are removed at once.', 'manager_sleep=': 'Pause between two removals.', 'manager_threshold=': 'Longest time of one removal.', 'loader_files=': 'How many files are read at once at the start.', 'loader_sleep=': 'Pause between two reads.', 'loader_threshold=': 'Longest time of one read.', 'purger=': 'Removes entries that match a pattern (NGINX Plus).', 'purger_files=': 'How many files the purger looks at once.', 'purger_sleep=': 'Pause of the purger.', 'purger_threshold=': 'Longest step of the purger.',
  },
  access_log: { off: 'Writes no log.', 'buffer=': 'Collects this much before it writes.', gzip: 'Compresses the log.', 'gzip=': 'Compresses the log, with this level.', 'flush=': 'Writes at least this often.', 'if=': 'Writes only if this value is not empty and not `0`.' },
  error_log: { debug: 'All details, for finding errors.', info: 'From information on.', notice: 'From notices on.', warn: 'From warnings on.', error: 'From errors on.', crit: 'Only critical errors and worse.', alert: 'Only alerts and worse.', emerg: 'Only when nginx cannot work.', json: 'Writes JSON.', stderr: 'Error output of nginx.' },
  log_format: { 'escape=': 'How special characters are written: `default`, `json` or `none`.' },
  resolver: { 'valid=': 'How long an answer is kept.', 'ipv4=': 'If IPv4 addresses are looked up.', 'ipv6=': 'If IPv6 addresses are looked up.', 'status_zone=': 'Collects numbers under this name.' },
  limit_req: { 'zone=': 'Name from `limit_req_zone`.', 'burst=': 'How many extra requests can wait.', nodelay: 'Answers the extra requests at once.', 'delay=': 'From how many extra requests on nginx slows down.' },
  limit_req_zone: { 'zone=': 'Name and size of the memory. 1 MB holds about 16,000 addresses.', 'rate=': 'Allowed speed: `r/s` per second, `r/m` per minute.', sync: 'Shares the memory with other servers.' },
  limit_conn_zone: { 'zone=': 'Name and size of the memory.' },
  sticky: { cookie: 'Uses a cookie.', route: 'Uses a name from the request.', learn: 'Remembers the session that the server gives.', 'expires=': 'How long the browser keeps the cookie.', 'domain=': 'Domain of the cookie.', httponly: 'JavaScript cannot read the cookie.', secure: 'Only with HTTPS.', 'samesite=': 'If other websites can send the cookie.', 'path=': 'Path of the cookie.', 'create=': 'Where a new session is.', 'lookup=': 'Where a known session is.', 'zone=': 'Memory for sessions.', 'timeout=': 'When a session is forgotten.', header: 'Remembers at once after the header.', sync: 'Shares the memory with other servers.' },
  open_file_cache: { off: 'Turns the cache off.', 'max=': 'How many entries at most.', 'inactive=': 'Removes entries that nobody used in this time.', 'min_uses=': 'From how many uses on a file stays open.', 'valid=': 'When entries are checked again.' },
  thread_pool: { 'threads=': 'Number of threads.', 'max_queue=': 'How many jobs can wait.' },
  health_check: { 'interval=': 'Time between two checks.', 'jitter=': 'Random extra time.', 'fails=': 'After how many errors the server counts as down.', 'passes=': 'After how many good checks it counts as up.', 'uri=': 'Address to ask.', mandatory: 'A new server must pass a check first.', persistent: 'Keeps the state after a reload.', 'match=': 'Rules from a `match` block.', 'port=': 'Port for the check.', 'type=': 'Kind of the check.', 'keepalive_time=': 'Keeps the connection for checks open.', udp: 'Checks with UDP.' },
  next_upstream: {
    error: 'The connection failed.', timeout: 'It took too long.', denied: 'The address was not allowed.', invalid_header: 'The answer was empty or wrong.', updating: 'The entry is being renewed.', non_idempotent: 'Also for `POST` and similar, which may then run twice.', off: 'Never.', on: 'If the connection failed.', http_500: 'The answer was 500.', http_502: 'The answer was 502.', http_503: 'The answer was 503.', http_504: 'The answer was 504.', http_403: 'The answer was 403.', http_404: 'The answer was 404.', http_429: 'The answer was 429.', invalid_response: 'The answer was wrong.', not_found: 'The key was not found.',
  },
  gzip_proxied: { off: 'Never.', any: 'Always.', expired: 'If the answer is too old for caches.', 'no-cache': 'If caches must ask again.', 'no-store': 'If caches must not keep it.', private: 'If it is only for one visitor.', no_last_modified: 'If the answer has no time.', no_etag: 'If the answer has no `ETag`.', auth: 'If the visitor is logged in.' },
  cookie_flags: { secure: 'Only with HTTPS.', nosecure: 'Removes `secure`.', httponly: 'JavaScript cannot read the cookie.', nohttponly: 'Removes `httponly`.', 'samesite=strict': 'Other websites never send the cookie.', 'samesite=lax': 'Other websites send the cookie only with links.', 'samesite=none': 'All websites send the cookie.', nosamesite: 'Removes `samesite`.', off: 'Changes nothing.' },
  ssl_session_cache: { off: 'Tells visitors that sessions cannot be used again.', none: 'Tells visitors that they can, but keeps nothing.', builtin: 'Cache for one worker only.', 'builtin:': 'Cache for one worker only, with this many sessions.', 'shared:': 'Name and size of a cache for all workers. 1 MB holds about 4,000 sessions.' },
  protocols: { SSLv2: 'Very old and unsafe.', SSLv3: 'Very old and unsafe.', TLSv1: 'Old and unsafe.', 'TLSv1.1': 'Old and unsafe.', 'TLSv1.2': 'Safe.', 'TLSv1.3': 'Newest and fastest.' },
  valid_referers: { none: 'Requests without this header.', blocked: 'The header was removed on the way.', server_names: 'Pages of this server.' },
  bind: { transparent: 'Uses the address of the visitor, even if it is not one of this computer.', off: 'Lets the system choose.' },
  random: { two: 'Picks two servers and takes the better one.', least_conn: 'The one with fewer connections.', 'least_time=header': 'The one that begins to answer first (NGINX Plus).', 'least_time=last_byte': 'The one that finishes first (NGINX Plus).' },
  hash: { consistent: 'Moves only few visitors when a server is added or removed.' },
  expires: { off: 'Adds nothing.', max: 'Keep it for ten years.', epoch: 'Do not keep it.', modified: 'Count from the last change of the file.' },
  use: { select: 'Works everywhere.', poll: 'Works everywhere.', kqueue: 'For FreeBSD and macOS.', epoll: 'For Linux.', '/dev/poll': 'For Solaris.', eventport: 'For Solaris.' },
  aio: { on: 'Uses the system.', off: 'Off.', threads: 'Uses extra threads.', 'threads=': 'Uses the threads of this pool.' },
  ignore_headers: { 'X-Accel-Redirect': 'Another address inside nginx.', 'X-Accel-Expires': 'How long to cache.', 'X-Accel-Limit-Rate': 'Speed limit.', 'X-Accel-Buffering': 'Buffering on or off.', 'X-Accel-Charset': 'Character set.', Expires: 'How long to cache.', 'Cache-Control': 'Rules for caches.', 'Set-Cookie': 'Cookies. nginx does not cache answers with them otherwise.', Vary: 'On which header fields the answer depends.' },
  image_filter: { off: 'Off.', test: 'Checks that it is a picture.', size: 'Shows the size as JSON.', rotate: 'Turns the picture.', resize: 'Makes the picture smaller to fit.', crop: 'Makes the picture smaller and cuts the rest off.' },
};
/** Which directives share the parameters of another one. */
export const PARAMS_OF: [RegExp, string][] = [
  [/_cache_path$/, 'cache_path'], [/_next_upstream$|_cache_use_stale$/, 'next_upstream'], [/^proxy_cookie_flags$|^userid_flags$/, 'cookie_flags'], [/ssl_protocols$|^js_fetch_protocols$/, 'protocols'], [/_bind$/, 'bind'], [/_ignore_headers$/, 'ignore_headers'], [/^open_(log_)?file_cache$/, 'open_file_cache'], [/^ssl_session_cache$/, 'ssl_session_cache'],
];
