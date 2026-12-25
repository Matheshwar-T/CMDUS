/** Names of MySQL 9.7, taken from its source code, with own descriptions. */
const pairs = (t: string) => new Map(t.split('\n').map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)] as const; }));
/** Name, values, description. */
export const FUNCTIONS = pairs(`ABS|number|Number without its sign.
ACOS|number|Arc cosine.
ADDDATE|date, days|Adds days or an interval to a date.
ADDTIME|time, time|Adds a time.
AES_DECRYPT|data, key|Decrypts data of \`AES_ENCRYPT()\`.
AES_ENCRYPT|text, key|Encrypts with AES.
ANY_VALUE|column|Any value of the group. Avoids the error of \`ONLY_FULL_GROUP_BY\`.
ASCII|text|Number of the first byte.
ASIN|number|Arc sine.
ATAN|number|Arc tangent.
ATAN2|y, x|Arc tangent of two numbers.
AVG|number|Average of the group. \`NULL\` does not count.
BENCHMARK|times, expression|Runs an expression many times, to measure it.
BIN|number|Number in binary form, as text.
BIN_TO_UUID|bytes|UUID as text, from 16 bytes.
BIT_AND|number|Bits that are set in all rows of the group.
BIT_COUNT|number|How many bits are set.
BIT_LENGTH|text|Length in bits.
BIT_OR|number|Bits that are set in at least one row of the group.
BIT_XOR|number|Exclusive or of all bits of the group.
CAST|value AS type|Turns the value into another type.
CEIL|number|Rounds up.
CEILING|number|Rounds up.
CHAR|numbers|Text from character numbers.
CHAR_LENGTH|text|Length in characters.
CHARACTER_LENGTH|text|Length in characters.
CHARSET|text|Character set of the text.
COALESCE|values|The first value that is not \`NULL\`.
COERCIBILITY|text|How strongly the collation of the text counts.
COLLATION|text|Collation of the text.
COMPRESS|text|Compresses the text.
CONCAT|texts|Joins texts. The result is \`NULL\` if one of them is \`NULL\`.
CONCAT_WS|separator, texts|Joins texts with a separator. Skips \`NULL\`.
CONNECTION_ID||Number of this connection.
CONV|number, from, to|Turns a number into another base.
CONVERT|value, type|Turns the value into another type, or with \`USING\` into another character set.
CONVERT_TZ|time, from, to|Turns a time into another time zone.
COS|number|Cosine.
COT|number|Cotangent.
COUNT|column or *|How many rows. \`COUNT(*)\` counts all rows, \`COUNT(column)\` only those that are not \`NULL\`.
CRC32|text|Checksum of the text.
CUME_DIST||Share of the rows that are not after this one.
CURDATE||Date of today.
CURRENT_DATE||Date of today.
CURRENT_ROLE||Roles that are active now.
CURRENT_TIME||Time of day now.
CURRENT_TIMESTAMP||Date and time now.
CURRENT_USER||Account that the server uses for your rights.
CURTIME||Time of day now.
DATABASE||Name of the current database.
DATE|time|Only the date.
DATE_ADD|date, INTERVAL n unit|Adds an interval to a date.
DATE_FORMAT|date, format|Writes a date in a format such as \`%Y-%m-%d\`.
DATE_SUB|date, INTERVAL n unit|Subtracts an interval from a date.
DATEDIFF|date, date|Days between two dates: the first minus the second.
DAY|date|Day of the month.
DAYNAME|date|Name of the weekday.
DAYOFMONTH|date|Day of the month.
DAYOFWEEK|date|Number of the weekday. 1 is Sunday.
DAYOFYEAR|date|Day of the year.
DEFAULT|column|Default value of the column.
DEGREES|number|Turns radians into degrees.
DENSE_RANK||Rank without gaps after equal values.
ELT|n, texts|The text with the number n.
ETAG|values|Hash of the values, to notice changes.
EXP|number|e to the power of the number.
EXPORT_SET|bits, on, off|Text for each bit of a number.
EXTRACT|unit FROM date|A part of the date, for example \`YEAR\`.
EXTRACTVALUE|xml, path|Text from XML, found by XPath.
FIELD|text, texts|Position of the text among the others. Good for an own order.
FIND_IN_SET|text, list|Position in a text with commas.
FIRST_VALUE|column|Value of the first row of the window.
FLOOR|number|Rounds down.
FORMAT|number, digits|Number with commas between thousands, as text.
FORMAT_BYTES|number|Number of bytes with a unit.
FORMAT_PICO_TIME|number|Picoseconds with a unit.
FOUND_ROWS||How many rows there were without \`LIMIT\`. Deprecated: use \`COUNT(*)\`.
FROM_BASE64|text|Decodes Base64.
FROM_DAYS|number|Date from a number of days.
FROM_UNIXTIME|seconds|Date and time from Unix seconds.
FROM_VECTOR|vector|Vector as text.
GET_FORMAT|type, country|Format for \`DATE_FORMAT()\`.
GET_LOCK|name, seconds|Gets a lock with this name, or gives up after some seconds.
GREATEST|values|The largest value.
GROUP_CONCAT|column|Joins the values of the group into one text.
GROUPING|column|1 for rows with totals of \`WITH ROLLUP\`.
GTID_SUBSET|set, set|If all GTIDs of the first set are in the second.
GTID_SUBTRACT|set, set|GTIDs that are only in the first set.
HEX|value|Value as hexadecimal digits.
HOUR|time|Hour.
ICU_VERSION||Version of the library for regular expressions.
IF|condition, yes, no|The second value if the condition is true, otherwise the third.
IFNULL|value, other|The other value if the first is \`NULL\`.
INET_ATON|address|IPv4 address as a number.
INET_NTOA|number|IPv4 address from a number.
INET6_ATON|address|IPv6 or IPv4 address as bytes.
INET6_NTOA|bytes|Address from bytes.
INSERT|text, at, length, new|Replaces a part of the text.
INSTR|text, part|Position of the part in the text. 0 if it is not there.
INTERVAL|number, numbers|Position of the number among sorted numbers.
IS_FREE_LOCK|name|If the lock is free.
IS_IPV4|text|If the text is an IPv4 address.
IS_IPV4_COMPAT|bytes|If it is an IPv6 address that holds an IPv4 address.
IS_IPV4_MAPPED|bytes|If it is an IPv4 address written as IPv6.
IS_IPV6|text|If the text is an IPv6 address.
IS_USED_LOCK|name|Number of the connection that has the lock.
IS_UUID|text|If the text is a UUID.
ISNULL|value|1 if the value is \`NULL\`.
JSON_ARRAY|values|Makes a JSON array.
JSON_ARRAY_APPEND|json, path, value|Adds a value at the end of an array.
JSON_ARRAY_INSERT|json, path, value|Inserts a value into an array.
JSON_ARRAYAGG|column|JSON array with the values of the group.
JSON_CONTAINS|json, value|If the JSON contains the value.
JSON_CONTAINS_PATH|json, one or all, paths|If the JSON has something at the paths.
JSON_DEPTH|json|How deeply the JSON is nested.
JSON_DUALITY_OBJECT|names and values|JSON object for a view that can be changed as JSON.
JSON_EXTRACT|json, path|Value at the path. Short form: \`->\`.
JSON_INSERT|json, path, value|Adds a value, if there is none yet.
JSON_KEYS|json|Names in the object.
JSON_LENGTH|json|How many elements there are.
JSON_MERGE|json, json|Old name of \`JSON_MERGE_PRESERVE()\`. Deprecated.
JSON_MERGE_PATCH|json, json|Joins two JSON values. Values of the second replace those of the first.
JSON_MERGE_PRESERVE|json, json|Joins two JSON values and keeps all of them.
JSON_OBJECT|names and values|Makes a JSON object.
JSON_OBJECTAGG|name, value|JSON object from the rows of the group.
JSON_OVERLAPS|json, json|If both have something in common.
JSON_PRETTY|json|JSON with line breaks.
JSON_QUOTE|text|Text as a JSON string.
JSON_REMOVE|json, paths|Removes values.
JSON_REPLACE|json, path, value|Replaces values that exist.
JSON_SCHEMA_VALID|schema, json|If the JSON fits the schema.
JSON_SCHEMA_VALIDATION_REPORT|schema, json|Report why the JSON does not fit the schema.
JSON_SEARCH|json, one or all, text|Path of the text.
JSON_SET|json, path, value|Adds or replaces a value.
JSON_STORAGE_FREE|json|Bytes that became free after a change.
JSON_STORAGE_SIZE|json|Bytes that the JSON needs.
JSON_TABLE|json, path COLUMNS (…)|Turns JSON into rows and columns.
JSON_TYPE|json|Type of the JSON value.
JSON_UNQUOTE|json|Text without the quotes of JSON. Short form with a path: \`->>\`.
JSON_VALID|text|If the text is valid JSON.
JSON_VALUE|json, path|A single value at the path, with a type.
LAG|column, n|Value of an earlier row of the window.
LAST_DAY|date|Last day of the month.
LAST_INSERT_ID||Number that \`AUTO_INCREMENT\` gave to your last new row.
LAST_VALUE|column|Value of the last row of the window. Normally the window ends at the current row!
LCASE|text|Text in lower case.
LEAD|column, n|Value of a later row of the window.
LEAST|values|The smallest value.
LEFT|text, length|Beginning of the text.
LENGTH|text|Length in bytes, not in characters.
LN|number|Natural logarithm.
LOAD_FILE|path|Content of a file on the server.
LOCALTIME||Date and time now.
LOCALTIMESTAMP||Date and time now.
LOCATE|part, text|Position of the part in the text. 0 if it is not there.
LOG|number|Natural logarithm, or with two values that of a base.
LOG10|number|Logarithm of base 10.
LOG2|number|Logarithm of base 2.
LOWER|text|Text in lower case.
LPAD|text, length, fill|Fills the text on the left.
LTRIM|text|Removes spaces on the left.
MAKE_SET|bits, texts|Texts whose bit is set.
MAKEDATE|year, day|Date from a year and a day of the year.
MAKETIME|h, m, s|Time from hour, minute and second.
MASTER_POS_WAIT|file, position|Old name of \`SOURCE_POS_WAIT()\`.
MAX|column|Largest value of the group.
MD5|text|MD5 hash. Not safe for passwords. Since MySQL 9.6, it needs the component \`classic_hashing\`.
MICROSECOND|time|Microseconds.
MID|text, at, length|Part of the text.
MIN|column|Smallest value of the group.
MINUTE|time|Minute.
MOD|number, number|Rest of a division.
MONTH|date|Month as a number.
MONTHNAME|date|Name of the month.
NAME_CONST|name, value|Value with a column name. For internal use.
NOW||Date and time when the statement began.
NTH_VALUE|column, n|Value of the row n of the window.
NTILE|n|Splits the rows into n groups and gives the number of the group.
NULLIF|value, value|\`NULL\` if both are equal, otherwise the first.
OCT|number|Number in octal form.
OCTET_LENGTH|text|Length in bytes.
ORD|text|Number of the first character.
PERCENT_RANK||Rank from 0 to 1.
PERIOD_ADD|month, n|Adds months to a month like \`202601\`.
PERIOD_DIFF|month, month|Months between two months like \`202601\`.
PI||The number π.
POSITION|part IN text|Position of the part in the text.
POW|number, power|Number to a power.
POWER|number, power|Number to a power.
PS_CURRENT_THREAD_ID||Number of this thread in the Performance Schema.
PS_THREAD_ID|connection|Number of the thread of a connection.
QUARTER|date|Quarter of the year.
QUOTE|text|Text in quotes, for use in a statement.
RADIANS|number|Turns degrees into radians.
RAND||Random number from 0 to 1.
RANDOM_BYTES|length|Random bytes that are safe for keys.
RANK||Rank. Equal values get the same rank, and a gap follows.
REGEXP_INSTR|text, pattern|Position of the part that fits the regular expression.
REGEXP_LIKE|text, pattern|If the text fits the regular expression.
REGEXP_REPLACE|text, pattern, new|Replaces what fits the regular expression.
REGEXP_SUBSTR|text, pattern|The part that fits the regular expression.
RELEASE_ALL_LOCKS||Frees all your locks.
RELEASE_LOCK|name|Frees the lock.
REPEAT|text, n|Repeats the text.
REPLACE|text, old, new|Replaces all places of a text.
REVERSE|text|Text backwards.
RIGHT|text, length|End of the text.
ROLES_GRAPHML||Roles as a graph in XML.
ROUND|number, digits|Rounds the number.
ROW_COUNT||How many rows the last statement changed.
ROW_NUMBER||Number of the row in the window.
RPAD|text, length, fill|Fills the text on the right.
RTRIM|text|Removes spaces on the right.
SCHEMA||Name of the current database.
SEC_TO_TIME|seconds|Time from seconds.
SECOND|time|Second.
SESSION_USER||User name and computer that you gave at the login.
SHA|text|SHA-1 hash. Not safe for passwords. Since MySQL 9.6, it needs the component \`classic_hashing\`.
SHA1|text|SHA-1 hash. Not safe for passwords. Since MySQL 9.6, it needs the component \`classic_hashing\`.
SHA2|text, bits|SHA-2 hash, for example with 256 bits.
SIGN|number|-1, 0 or 1, by the sign.
SIN|number|Sine.
SLEEP|seconds|Waits.
SOUNDEX|text|Code for the English sound of a word.
SOURCE_POS_WAIT|file, position|Waits until the replica has reached a position.
SPACE|n|That many spaces.
SQRT|number|Square root.
STATEMENT_DIGEST|statement|Hash of the form of a statement.
STATEMENT_DIGEST_TEXT|statement|Form of a statement, without values.
STD|number|Standard deviation.
STDDEV|number|Standard deviation.
STDDEV_POP|number|Standard deviation of the whole population.
STDDEV_SAMP|number|Standard deviation of a sample.
STR_TO_DATE|text, format|Reads a date from a text by a format.
STRCMP|text, text|Compares two texts: -1, 0 or 1.
STRING_TO_VECTOR|text|Vector from a text like \`[1,2,3]\`.
SUBDATE|date, days|Subtracts days or an interval from a date.
SUBSTR|text, at, length|Part of the text. The first character is 1.
SUBSTRING|text, at, length|Part of the text. The first character is 1.
SUBSTRING_INDEX|text, separator, n|The text before the n-th separator. With a negative n, counted from the end.
SUBTIME|time, time|Subtracts a time.
SUM|number|Sum of the group. \`NULL\` if there are no rows.
SYSDATE||Date and time at this very moment, not at the start of the statement.
SYSTEM_USER||User name and computer that you gave at the login.
TAN|number|Tangent.
TIME|value|Only the time of day.
TIME_FORMAT|time, format|Writes a time in a format.
TIME_TO_SEC|time|Seconds of a time.
TIMEDIFF|time, time|Time between two times.
TIMESTAMP|value|Date and time from the value.
TIMESTAMPADD|unit, n, date|Adds n units to a date.
TIMESTAMPDIFF|unit, from, to|Whole units between two dates.
TO_BASE64|text|Encodes as Base64.
TO_DAYS|date|Date as a number of days.
TO_SECONDS|date|Date as a number of seconds.
TO_VECTOR|text|Vector from a text.
TRIM|text|Removes spaces at both ends, or other characters.
TRUNCATE|number, digits|Cuts off digits without rounding.
UCASE|text|Text in upper case.
UNCOMPRESS|data|Unpacks data of \`COMPRESS()\`.
UNCOMPRESSED_LENGTH|data|Length before the compression.
UNHEX|digits|Bytes from hexadecimal digits.
UNIX_TIMESTAMP|date|Seconds since 1970.
UPDATEXML|xml, path, new|XML with a replaced part.
UPPER|text|Text in upper case.
USER||User name and computer that you gave at the login.
UTC_DATE||Date of today in UTC.
UTC_TIME||Time of day in UTC.
UTC_TIMESTAMP||Date and time in UTC.
UUID||New UUID.
UUID_SHORT||New unique number.
UUID_TO_BIN|uuid|UUID as 16 bytes. With \`1\` as second value, it sorts better.
VALIDATE_PASSWORD_STRENGTH|password|Strength of a password from 0 to 100. Needs the component \`validate_password\`.
VALUES|column|Value that \`INSERT\` wanted to write. Deprecated: use an alias for the new row.
VAR_POP|number|Variance of the whole population.
VAR_SAMP|number|Variance of a sample.
VARIANCE|number|Variance.
VECTOR_DIM|vector|How many numbers the vector has.
VECTOR_TO_STRING|vector|Vector as text.
VERSION||Version of the server.
WAIT_FOR_EXECUTED_GTID_SET|set|Waits until the server has these GTIDs.
WEEK|date|Number of the week. The counting depends on \`default_week_format\`.
WEEKDAY|date|Number of the weekday. 0 is Monday.
WEEKOFYEAR|date|Number of the week by ISO, from 1 to 53.
WEIGHT_STRING|text|Bytes that decide the order of the text.
YEAR|date|Year.
YEARWEEK|date|Year and week.
POINT|x, y|Makes a point.
LINESTRING|points|Makes a line from points.
POLYGON|lines|Makes a polygon from closed lines.
MULTIPOINT|points|Makes a group of points.
MULTILINESTRING|lines|Makes a group of lines.
MULTIPOLYGON|polygons|Makes a group of polygons.
GEOMETRYCOLLECTION|shapes|Makes a group of shapes.
GEOMCOLLECTION|shapes|Makes a group of shapes.
MBRCONTAINS|shape, shape|If the rectangle around the first contains that of the second.
MBRCOVEREDBY|shape, shape|If the rectangle around the first is covered by that of the second.
MBRCOVERS|shape, shape|If the rectangle around the first covers that of the second.
MBRDISJOINT|shape, shape|If the rectangles around both have nothing in common.
MBREQUALS|shape, shape|If the rectangles around both are equal.
MBRINTERSECTS|shape, shape|If the rectangles around both meet.
MBROVERLAPS|shape, shape|If the rectangles around both overlap.
MBRTOUCHES|shape, shape|If the rectangles around both touch.
MBRWITHIN|shape, shape|If the rectangle around the first is inside that of the second.
ST_AREA|shape|Area.
ST_ASBINARY|shape|Shape in the binary form WKB.
ST_ASWKB|shape|Shape in the binary form WKB.
ST_ASGEOJSON|shape|Shape as GeoJSON.
ST_ASTEXT|shape|Shape as text, such as \`POINT(1 2)\`.
ST_ASWKT|shape|Shape as text, such as \`POINT(1 2)\`.
ST_BUFFER|shape, distance|Everything within a distance of the shape.
ST_BUFFER_STRATEGY|name|Setting for \`ST_BUFFER()\`.
ST_CENTROID|shape|Center of the shape.
ST_COLLECT|shape|Joins the shapes of the group.
ST_CONTAINS|shape, shape|If the first contains the second.
ST_CONVEXHULL|shape|Smallest shape without dents around it.
ST_CROSSES|shape, shape|If both cross.
ST_DIFFERENCE|shape, shape|The first without the second.
ST_DIMENSION|shape|Dimension: 0 for points, 1 for lines, 2 for areas.
ST_DISJOINT|shape, shape|If both have nothing in common.
ST_DISTANCE|shape, shape|Distance.
ST_DISTANCE_SPHERE|point, point|Distance on the globe in meters.
ST_ENDPOINT|line|Last point of the line.
ST_ENVELOPE|shape|Rectangle around the shape.
ST_EQUALS|shape, shape|If both are equal.
ST_EXTERIORRING|polygon|Outer line of the polygon.
ST_FRECHETDISTANCE|shape, shape|Fréchet distance: how different the two lines run.
ST_GEOHASH|point, length|Geohash of the point.
ST_GEOMETRYN|group, n|Shape n of the group.
ST_GEOMETRYTYPE|shape|Kind of the shape.
ST_GEOMFROMGEOJSON|json|Shape from GeoJSON.
ST_GEOMFROMTEXT|text, srid|Shape from a text such as \`POINT(1 2)\`.
ST_GEOMFROMWKB|bytes|Shape from the binary form WKB.
ST_HAUSDORFFDISTANCE|shape, shape|Hausdorff distance: the largest distance to the other shape.
ST_INTERIORRINGN|polygon, n|Hole n of the polygon.
ST_INTERSECTION|shape, shape|What both have in common.
ST_INTERSECTS|shape, shape|If both meet.
ST_ISCLOSED|line|If the line is closed.
ST_ISEMPTY|shape|If the shape is empty.
ST_ISSIMPLE|shape|If the shape does not cross itself.
ST_ISVALID|shape|If the shape is valid.
ST_LATFROMGEOHASH|geohash|Latitude of a geohash.
ST_LATITUDE|point|Latitude.
ST_LENGTH|line|Length of the line.
ST_LINEINTERPOLATEPOINT|line, share|Point at a share of the line.
ST_LINEINTERPOLATEPOINTS|line, share|Points at equal shares of the line.
ST_LONGFROMGEOHASH|geohash|Longitude of a geohash.
ST_LONGITUDE|point|Longitude.
ST_MAKEENVELOPE|point, point|Rectangle from two corners.
ST_NUMGEOMETRIES|group|How many shapes the group has.
ST_NUMINTERIORRING|polygon|How many holes the polygon has.
ST_NUMINTERIORRINGS|polygon|How many holes the polygon has.
ST_NUMPOINTS|line|How many points the line has.
ST_OVERLAPS|shape, shape|If both overlap.
ST_POINTATDISTANCE|line, distance|Point at a distance along the line.
ST_POINTFROMGEOHASH|geohash, srid|Point from a geohash.
ST_POINTN|line, n|Point n of the line.
ST_SIMPLIFY|shape, distance|Shape with fewer points.
ST_SRID|shape|Number of the coordinate system.
ST_STARTPOINT|line|First point of the line.
ST_SWAPXY|shape|Swaps both coordinates.
ST_SYMDIFFERENCE|shape, shape|Parts that are in only one of both.
ST_TOUCHES|shape, shape|If both touch.
ST_TRANSFORM|shape, srid|Shape in another coordinate system.
ST_UNION|shape, shape|Both shapes together.
ST_VALIDATE|shape|The shape if it is valid, otherwise \`NULL\`.
ST_WITHIN|shape, shape|If the first is inside the second.
ST_X|point|First coordinate.
ST_Y|point|Second coordinate.`);
/** Beginnings of statements. */
export const STATEMENTS = pairs(`SELECT|Reads rows.
WITH|Names a query first, then uses it like a table.
INSERT|Adds rows.
REPLACE|Adds rows. A row with the same key is deleted first.
UPDATE|Changes rows.
DELETE|Deletes rows.
TABLE|Reads a whole table.
VALUES|Gives back the rows that are written here.
CALL|Runs a stored procedure.
DO|Runs an expression without a result.
HANDLER|Reads rows directly from a table, without a query.
LOAD DATA|Reads rows from a text file into a table.
LOAD XML|Reads rows from an XML file into a table.
IMPORT TABLE|Takes over MyISAM tables from files.
CREATE DATABASE|Creates a database.
CREATE SCHEMA|Creates a database.
CREATE TABLE|Creates a table.
CREATE TEMPORARY TABLE|Creates a table that only this connection sees and that disappears at its end.
CREATE INDEX|Creates an index. Searches get faster, writing a little slower.
CREATE UNIQUE INDEX|Creates an index that allows each value only once.
CREATE FULLTEXT INDEX|Creates an index for searching words in texts.
CREATE SPATIAL INDEX|Creates an index for shapes.
CREATE VIEW|Creates a view: a query with a name, used like a table.
CREATE PROCEDURE|Creates a stored procedure, which \`CALL\` runs.
CREATE FUNCTION|Creates a function for use in expressions.
CREATE AGGREGATE FUNCTION|Loads an aggregate function from a library.
CREATE TRIGGER|Creates a trigger: statements that run by themselves when rows change.
CREATE EVENT|Creates an event: statements that run at certain times.
CREATE USER|Creates an account.
CREATE ROLE|Creates a role: rights with a name, which accounts can get.
CREATE SERVER|Saves the address of another server for \`FEDERATED\` tables.
CREATE TABLESPACE|Creates a tablespace: a file that holds tables.
CREATE UNDO TABLESPACE|Creates a tablespace for undo data.
CREATE LOGFILE GROUP|Creates a group of log files for NDB Cluster.
CREATE SPATIAL REFERENCE SYSTEM|Creates a coordinate system.
CREATE RESOURCE GROUP|Creates a group with certain processors and a priority.
CREATE LIBRARY|Creates a library of code for stored programs.
CREATE MASKING POLICY|Creates a rule that hides parts of values.
ALTER DATABASE|Changes the settings of a database.
ALTER SCHEMA|Changes the settings of a database.
ALTER TABLE|Changes the structure of a table.
ALTER VIEW|Replaces the query of a view.
ALTER USER|Changes an account, for example its password.
ALTER EVENT|Changes an event.
ALTER PROCEDURE|Changes the settings of a procedure, not its code.
ALTER FUNCTION|Changes the settings of a function, not its code.
ALTER INSTANCE|Does something with the whole server, for example with its keys.
ALTER SERVER|Changes a saved address of another server.
ALTER TABLESPACE|Changes a tablespace.
ALTER UNDO TABLESPACE|Changes a tablespace for undo data.
ALTER LOGFILE GROUP|Changes a group of log files for NDB Cluster.
ALTER RESOURCE GROUP|Changes a resource group.
ALTER LIBRARY|Changes the comment of a library.
DROP DATABASE|Deletes a database with all its tables.
DROP SCHEMA|Deletes a database with all its tables.
DROP TABLE|Deletes a table with all its rows.
DROP TEMPORARY TABLE|Deletes a temporary table.
DROP VIEW|Deletes a view. The data stays.
DROP INDEX|Deletes an index. The data stays.
DROP PROCEDURE|Deletes a stored procedure.
DROP FUNCTION|Deletes a function.
DROP TRIGGER|Deletes a trigger.
DROP EVENT|Deletes an event.
DROP USER|Deletes an account.
DROP ROLE|Deletes a role.
DROP SERVER|Deletes a saved address of another server.
DROP TABLESPACE|Deletes a tablespace.
DROP UNDO TABLESPACE|Deletes a tablespace for undo data.
DROP LOGFILE GROUP|Deletes a group of log files.
DROP SPATIAL REFERENCE SYSTEM|Deletes a coordinate system.
DROP RESOURCE GROUP|Deletes a resource group.
DROP PREPARE|Frees a prepared statement.
DROP LIBRARY|Deletes a library.
DROP MASKING POLICY|Deletes a masking rule.
DROP TABLES|Deletes tables with all their rows.
CHECK TABLES|Checks tables for errors.
ANALYZE TABLES|Counts how the values are spread, so that queries choose better indexes.
OPTIMIZE TABLES|Rebuilds the tables to free space.
REPAIR TABLES|Repairs tables. Not for InnoDB.
RENAME TABLES|Renames tables.
TRUNCATE TABLE|Empties a table. It is created anew, and \`AUTO_INCREMENT\` starts again.
TRUNCATE|Empties a table. It is created anew, and \`AUTO_INCREMENT\` starts again.
RENAME TABLE|Renames tables.
RENAME USER|Renames accounts.
GRANT|Gives rights or roles to an account.
REVOKE|Takes rights or roles away.
SET DEFAULT ROLE|Sets the roles that are active after the login.
SET ROLE|Turns roles on or off in this connection.
SET PASSWORD|Sets a password.
SET NAMES|Sets the character set of this connection.
SET CHARACTER SET|Sets the character set of this connection.
SET CHARSET|Sets the character set of this connection.
SET TRANSACTION|Sets how the next transaction is isolated from others.
SET SESSION TRANSACTION|Sets how transactions of this connection are isolated.
SET GLOBAL TRANSACTION|Sets how transactions of new connections are isolated.
SET RESOURCE GROUP|Moves threads into a resource group.
SET|Sets variables.
START TRANSACTION|Starts a transaction. \`COMMIT\` saves it, \`ROLLBACK\` undoes it.
BEGIN|Starts a transaction. \`COMMIT\` saves it, \`ROLLBACK\` undoes it.
COMMIT|Saves the changes of the transaction.
ROLLBACK|Undoes the changes of the transaction.
ROLLBACK TO|Undoes the changes since the savepoint.
SAVEPOINT|Marks a place in the transaction to which you can go back.
RELEASE SAVEPOINT|Forgets a savepoint. The changes stay.
LOCK TABLES|Locks tables for this connection. It first saves an open transaction.
LOCK TABLE|Locks tables for this connection. It first saves an open transaction.
UNLOCK TABLES|Frees the locks on tables.
UNLOCK TABLE|Frees the locks on tables.
LOCK INSTANCE FOR BACKUP|Stops changes that would disturb a backup of files.
UNLOCK INSTANCE|Ends the lock for a backup.
XA|Controls a transaction over several databases.
PREPARE|Prepares a statement with placeholders \`?\`.
EXECUTE|Runs a prepared statement.
DEALLOCATE PREPARE|Frees a prepared statement.
USE|Chooses the database.
DESCRIBE|Shows the columns of a table, or the plan of a query.
DESC|Shows the columns of a table, or the plan of a query.
EXPLAIN|Shows how the server would run a query. It does not run it.
EXPLAIN ANALYZE|Runs the query and shows its plan with real times.
HELP|Searches the help of the server.
ANALYZE TABLE|Counts how the values are spread, so that queries choose better indexes.
CHECK TABLE|Checks tables for errors.
CHECKSUM TABLE|Shows a checksum of the content.
OPTIMIZE TABLE|Rebuilds the table to free space.
REPAIR TABLE|Repairs a table. Not for InnoDB.
CACHE INDEX|Puts indexes of MyISAM tables into a certain cache.
LOAD INDEX INTO CACHE|Loads indexes of MyISAM tables into the cache.
FLUSH|Writes, empties or reloads internal data of the server.
FLUSH PRIVILEGES|Reads the tables with rights again. Only needed after you changed these tables directly.
FLUSH TABLES|Closes all tables.
FLUSH TABLES WITH READ LOCK|Closes all tables and allows only reading on the whole server.
FLUSH LOGS|Starts new log files.
FLUSH BINARY LOGS|Starts a new binary log.
FLUSH STATUS|Sets counters to zero.
FLUSH HOSTS|Forgets blocked computers. Removed in MySQL 8.4.
KILL|Ends a connection.
KILL QUERY|Stops the statement of a connection. The connection stays.
KILL CONNECTION|Ends a connection.
RESTART|Restarts the server.
SHUTDOWN|Stops the server.
RESET PERSIST|Deletes settings that \`SET PERSIST\` saved.
RESET REPLICA|Forgets the position of the replication.
RESET REPLICA ALL|Forgets the whole setup of the replication.
RESET BINARY LOGS AND GTIDS|Deletes all binary logs and the list of transactions.
PURGE BINARY LOGS|Deletes old binary logs.
BINLOG|Runs events from a binary log. \`mysqlbinlog\` writes such lines.
CLONE LOCAL DATA DIRECTORY|Copies all data into a folder of the server.
CLONE INSTANCE FROM|Copies all data from another server and replaces the own data.
INSTALL PLUGIN|Loads a plugin.
UNINSTALL PLUGIN|Unloads a plugin.
INSTALL COMPONENT|Loads a component.
UNINSTALL COMPONENT|Unloads a component.
CHANGE REPLICATION SOURCE TO|Sets from which server this replica copies.
CHANGE REPLICATION FILTER|Sets what this replica copies.
START REPLICA|Starts the replication.
STOP REPLICA|Stops the replication.
START GROUP_REPLICATION|Joins the group replication.
STOP GROUP_REPLICATION|Leaves the group replication.
GET DIAGNOSTICS|Reads details about errors into variables.
GET STACKED DIAGNOSTICS|Reads details about the error that a handler treats.
SIGNAL|Raises an own error or warning.
RESIGNAL|Passes an error on from a handler.
SHOW DATABASES|Lists the databases.
SHOW SCHEMAS|Lists the databases.
SHOW TABLES|Lists the tables.
SHOW FULL TABLES|Lists the tables and if they are views.
SHOW OPEN TABLES|Lists the tables in the cache.
SHOW TABLE STATUS|Shows size, engine and other details of tables.
SHOW COLUMNS|Shows the columns of a table.
SHOW FIELDS|Shows the columns of a table.
SHOW FULL COLUMNS|Shows the columns with collations, rights and comments.
SHOW FULL FIELDS|Shows the columns with collations, rights and comments.
SHOW INDEX|Shows the indexes of a table.
SHOW INDEXES|Shows the indexes of a table.
SHOW KEYS|Shows the indexes of a table.
SHOW CREATE TABLE|Shows the statement that creates the table.
SHOW CREATE VIEW|Shows the statement that creates the view.
SHOW CREATE DATABASE|Shows the statement that creates the database.
SHOW CREATE SCHEMA|Shows the statement that creates the database.
SHOW CREATE PROCEDURE|Shows the code of the procedure.
SHOW CREATE FUNCTION|Shows the code of the function.
SHOW CREATE TRIGGER|Shows the code of the trigger.
SHOW CREATE EVENT|Shows the code of the event.
SHOW CREATE USER|Shows the statement that creates the account.
SHOW CREATE LIBRARY|Shows the code of the library.
SHOW CREATE MASKING POLICY|Shows the masking rule.
SHOW PROCEDURE STATUS|Lists the stored procedures.
SHOW FUNCTION STATUS|Lists the functions.
SHOW LIBRARY STATUS|Lists the libraries.
SHOW PROCEDURE CODE|Shows the internal code of a procedure. Only in debug builds.
SHOW FUNCTION CODE|Shows the internal code of a function. Only in debug builds.
SHOW TRIGGERS|Lists the triggers.
SHOW EVENTS|Lists the events.
SHOW GRANTS|Shows the rights of an account.
SHOW PRIVILEGES|Lists all rights that exist.
SHOW PROCESSLIST|Lists the connections and what they do.
SHOW FULL PROCESSLIST|Lists the connections with their complete statements.
SHOW VARIABLES|Shows the settings.
SHOW GLOBAL VARIABLES|Shows the settings for new connections.
SHOW SESSION VARIABLES|Shows the settings of this connection.
SHOW STATUS|Shows counters of this connection.
SHOW GLOBAL STATUS|Shows counters of the whole server.
SHOW SESSION STATUS|Shows counters of this connection.
SHOW WARNINGS|Shows warnings of the last statement.
SHOW ERRORS|Shows errors of the last statement.
SHOW COUNT|Counts the errors or warnings.
SHOW ENGINES|Lists the storage engines.
SHOW ENGINE|Shows the state of a storage engine, for example its locks.
SHOW PLUGINS|Lists the plugins.
SHOW CHARACTER SET|Lists the character sets.
SHOW CHARSET|Lists the character sets.
SHOW COLLATION|Lists the collations.
SHOW BINARY LOGS|Lists the binary logs.
SHOW BINARY LOG STATUS|Shows the current binary log and its position.
SHOW BINLOG EVENTS|Shows the content of a binary log.
SHOW RELAYLOG EVENTS|Shows the content of a relay log.
SHOW REPLICA STATUS|Shows the state of the replication.
SHOW REPLICAS|Lists the replicas of this server.
SHOW PROFILE|Shows where a statement spent its time. Deprecated.
SHOW PROFILES|Lists statements with their times. Deprecated.
SHOW PARSE_TREE|Shows how the server reads a statement. Only in debug builds.
DECLARE|Declares a variable, condition, cursor or handler.
IF|Runs statements only if a condition is true.
CASE|Runs the statements of the first condition that fits.
LOOP|Repeats statements until \`LEAVE\`.
WHILE|Repeats statements as long as a condition is true.
REPEAT|Repeats statements until a condition is true.
LEAVE|Leaves a loop or block.
ITERATE|Starts the next round of a loop.
RETURN|Ends the function with this value.
OPEN|Opens a cursor.
FETCH|Reads the next row of a cursor into variables.
CLOSE|Closes a cursor.`);
/** Statements that MySQL 8.4 removed, with their new names. */
export const OLD = pairs(`SHOW MASTER STATUS|SHOW BINARY LOG STATUS
SHOW MASTER LOGS|SHOW BINARY LOGS
SHOW SLAVE STATUS|SHOW REPLICA STATUS
SHOW SLAVE HOSTS|SHOW REPLICAS
START SLAVE|START REPLICA
STOP SLAVE|STOP REPLICA
RESET SLAVE|RESET REPLICA
RESET MASTER|RESET BINARY LOGS AND GTIDS
CHANGE MASTER TO|CHANGE REPLICATION SOURCE TO
PURGE MASTER LOGS|PURGE BINARY LOGS`);
export const CLAUSES = pairs(`FROM|Tables to read from.
WHERE|Only rows for which this is true.
GROUP BY|Puts rows with equal values into one group.
HAVING|Only groups for which this is true.
ORDER BY|Sorts the rows.
LIMIT|At most this many rows.
OFFSET|Skips this many rows first.
WINDOW|Names windows for functions with \`OVER\`.
QUALIFY|Only rows for which this is true, after the window functions. New in MySQL 9.
JOIN|Adds rows of another table that fit.
INNER JOIN|Adds rows of another table. Only pairs that fit stay.
CROSS JOIN|Pairs each row with each row of the other table.
LEFT JOIN|Keeps all rows of the left table. Without a match, the right columns are \`NULL\`.
LEFT OUTER JOIN|Keeps all rows of the left table. Without a match, the right columns are \`NULL\`.
RIGHT JOIN|Keeps all rows of the right table. Without a match, the left columns are \`NULL\`.
RIGHT OUTER JOIN|Keeps all rows of the right table. Without a match, the left columns are \`NULL\`.
NATURAL JOIN|Joins by all columns with equal names.
NATURAL LEFT JOIN|Like \`LEFT JOIN\`, by all columns with equal names.
NATURAL RIGHT JOIN|Like \`RIGHT JOIN\`, by all columns with equal names.
STRAIGHT_JOIN|Like \`JOIN\`, but the left table is always read first.
ON|Condition for the match.
USING|Columns with equal names that must match.
UNION|Adds the rows of another query, without duplicates.
UNION ALL|Adds the rows of another query, with duplicates.
UNION DISTINCT|Adds the rows of another query, without duplicates.
INTERSECT|Only rows that both queries have.
EXCEPT|Only rows that the next query does not have.
INTO|Where the data goes.
VALUES|The new rows.
SET|Columns with their new values.
ON DUPLICATE KEY UPDATE|If the key exists already, change that row instead.
FOR UPDATE|Locks the rows, so that others cannot change them until the end of the transaction.
FOR SHARE|Locks the rows against changes. Others can still read them.
LOCK IN SHARE MODE|Old form of \`FOR SHARE\`.
NOWAIT|Reports an error at once if a row is locked.
SKIP LOCKED|Leaves out rows that are locked.
INTO OUTFILE|Writes the result into a new file on the server.
INTO DUMPFILE|Writes a single value into a file on the server.
WITH ROLLUP|Adds rows with totals.
PARTITION BY|Starts the calculation anew for each value of this.
OVER|Calculates over several rows, but keeps each row.`);
export const WORDS = pairs(`AS|Gives a name.
ALL|All of them.
DISTINCT|Without duplicates.
DISTINCTROW|Without duplicates.
AND|Both must be true.
OR|At least one must be true.
XOR|Exactly one must be true.
NOT|The opposite.
IN|Equal to one of the values.
LIKE|Fits the pattern: \`%\` is any text, \`_\` one character.
REGEXP|Fits the regular expression.
RLIKE|Fits the regular expression.
BETWEEN|From the first to the second value. Both are included.
IS|Tests for \`NULL\`, \`TRUE\` or \`FALSE\`.
NULL|No value.
IS NULL|If there is no value.
IS NOT NULL|If there is a value.
NOT IN|Equal to none of the values. With a \`NULL\` in the list, no row fits.
NOT LIKE|Does not fit the pattern.
NOT REGEXP|Does not fit the regular expression.
NOT BETWEEN|Outside of both values.
NOT EXISTS|If the query finds no row.
EXISTS|If the query finds at least one row.
ANY|At least one value of the query.
SOME|At least one value of the query.
TRUE|True: the number 1.
FALSE|False: the number 0.
UNKNOWN|Neither true nor false: \`NULL\`.
ASC|Smallest first. This is the default.
DESC|Largest first.
CASE|Chooses a value by conditions.
WHEN|If this is true,
THEN|then this.
ELSE|Otherwise.
ELSEIF|Otherwise, if this is true.
END|End.
DIV|Division without a rest.
MOD|Rest of a division.
INTERVAL|A span of time.
BINARY|Compares byte by byte.
COLLATE|Collation: how text is compared and sorted.
CHARACTER SET|Character set.
CHARSET|Character set.
DEFAULT|Default value.
NOT NULL|A value is needed.
PRIMARY KEY|Main key: each value only once, never \`NULL\`.
UNIQUE|Each value only once.
UNIQUE KEY|Each value only once.
UNIQUE INDEX|Index that allows each value only once.
KEY|Index.
INDEX|Index.
FULLTEXT|Index for searching words.
FULLTEXT KEY|Index for searching words.
FULLTEXT INDEX|Index for searching words.
SPATIAL|Index for shapes.
SPATIAL INDEX|Index for shapes.
SPATIAL KEY|Index for shapes.
FOREIGN KEY|Values must exist in another table.
REFERENCES|The other table and its column.
CONSTRAINT|Gives the rule a name.
CHECK|Only values for which this is true.
ENFORCED|The rule is checked.
NOT ENFORCED|The rule is not checked.
ON DELETE|If the row in the other table is deleted:
ON UPDATE|If the value changes in the other table, or for a time column, if the row changes:
CASCADE|do the same here.
RESTRICT|refuse it.
SET NULL|set the column to \`NULL\`.
SET DEFAULT|set the default value. InnoDB refuses this.
NO ACTION|refuse it.
AUTO_INCREMENT|The next number, given by itself.
UNSIGNED|No negative numbers.
SIGNED|Whole number with a sign.
ZEROFILL|Fills with zeros. Deprecated.
GENERATED ALWAYS|The value is calculated.
VIRTUAL|Calculated when it is read. Needs no space.
STORED|Calculated when it is written, and saved.
INVISIBLE|\`SELECT *\` does not show it. For an index: queries do not use it.
VISIBLE|Visible.
COMMENT|Text for people.
ENGINE|Storage engine.
ROW_FORMAT|How rows are saved.
IF EXISTS|Without this, a missing object is an error.
IF NOT EXISTS|Does nothing if it exists already.
OR REPLACE|Replaces an old one.
IGNORE|Turns errors into warnings and skips such rows.
LOW_PRIORITY|Waits until nobody reads. Only for tables such as MyISAM.
HIGH_PRIORITY|Before waiting changes. Only for tables such as MyISAM.
DELAYED|Is ignored today.
QUICK|Does not tidy the index. Only for MyISAM.
SQL_NO_CACHE|Without the query cache. Has no effect, because MySQL 8.0 has none.
SQL_CALC_FOUND_ROWS|Also counts the rows without \`LIMIT\`. Deprecated: use a second query with \`COUNT(*)\`.
SQL_BIG_RESULT|Tells the server that the result is large.
SQL_SMALL_RESULT|Tells the server that the result is small.
SQL_BUFFER_RESULT|Puts the result into a temporary table first.
RECURSIVE|The query can use itself.
LATERAL|The subquery can use columns of tables before it.
DUAL|A table without content, for queries without a table.
PARTITION|A part of a table.
ADD|Adds something.
ADD COLUMN|Adds a column.
ADD INDEX|Adds an index.
ADD KEY|Adds an index.
ADD UNIQUE|Adds an index that allows each value only once.
ADD CONSTRAINT|Adds a rule with a name.
ADD PRIMARY KEY|Adds the main key.
ADD FOREIGN KEY|Adds a rule: values must exist in another table.
DROP|Removes something.
DROP COLUMN|Deletes a column with its data.
DROP INDEX|Deletes an index.
DROP KEY|Deletes an index.
DROP PRIMARY KEY|Removes the main key.
DROP FOREIGN KEY|Removes the rule.
DROP CONSTRAINT|Removes the rule.
DROP CHECK|Removes the rule.
MODIFY|Changes the type of a column. Write all its settings again.
MODIFY COLUMN|Changes the type of a column. Write all its settings again.
CHANGE|Renames a column and changes its type.
CHANGE COLUMN|Renames a column and changes its type.
RENAME COLUMN|Renames a column.
RENAME INDEX|Renames an index.
RENAME KEY|Renames an index.
RENAME TO|New name.
RENAME|New name.
ALTER COLUMN|Changes the default value.
CONVERT TO CHARACTER SET|Changes the character set of the table and all its texts.
FIRST|At the first place.
AFTER|After this column.
BEFORE|Before the change.
ALGORITHM|How the change is made: \`INSTANT\` is fastest, \`COPY\` copies the table.
LOCK|What others can do meanwhile.
INPLACE|Without copying the table.
INSTANT|Only the description changes.
COPY|Copies the whole table.
NONE|None.
SHARED|Others can read.
EXCLUSIVE|Others must wait.
FORCE|Rebuilds the table, or in a query: use this index.
USE INDEX|Suggests this index.
FORCE INDEX|Uses this index if possible.
IGNORE INDEX|Does not use this index.
PARTITION BY RANGE|Parts by ranges of values.
PARTITION BY HASH|Parts by a hash.
PARTITION BY LIST|Parts by lists of values.
PARTITION BY KEY|Parts by a hash of the key.
VALUES LESS THAN|Values below this.
VALUES IN|These values.
MAXVALUE|Everything above.
PARTITIONS|How many parts.
IDENTIFIED BY|Password.
IDENTIFIED BY RANDOM PASSWORD|The server makes a random password and shows it once.
IDENTIFIED WITH|Method for the login.
TO|To.
WITH GRANT OPTION|The account can pass these rights on. Deprecated for roles: there it is \`WITH ADMIN OPTION\`.
WITH ADMIN OPTION|The account can pass this role on.
ALL PRIVILEGES|All rights at this level.
USAGE|No rights, only the login.
PRIVILEGES|Rights.
REQUIRE|What the connection needs.
SSL|Encrypted connection.
X509|Certificate of the client.
PASSWORD EXPIRE|A new password is needed at the next login.
ACCOUNT LOCK|Nobody can log in.
ACCOUNT UNLOCK|Login is allowed again.
DEFAULT ROLE|Roles that are active after the login.
GLOBAL|For all new connections, until the server restarts.
SESSION|Only for this connection.
LOCAL|Only for this connection. For \`LOAD DATA\`: a file on your own computer.
PERSIST|For all new connections, also after a restart.
PERSIST_ONLY|Only after the next restart.
TRANSACTION|Transaction.
ISOLATION LEVEL|How much a transaction sees of others.
READ UNCOMMITTED|Sees also changes that are not saved.
READ COMMITTED|Sees what others saved, also in the middle.
REPEATABLE READ|Sees the same data during the whole transaction. This is the default.
SERIALIZABLE|As if the transactions ran one after the other.
READ ONLY|Only reading.
READ WRITE|Reading and writing.
WITH CONSISTENT SNAPSHOT|Sees the data as they are now.
WORK|Has no effect.
AND CHAIN|Starts the next transaction at once.
RELEASE|Ends the connection afterwards.
READ|Others can read too.
WRITE|Only this connection can use the table.
DELIMITER|Sets the sign that ends a statement.
DETERMINISTIC|Equal values always give the same result.
NOT DETERMINISTIC|The result can change.
READS SQL DATA|Reads tables.
MODIFIES SQL DATA|Changes tables.
CONTAINS SQL|Has SQL, but reads no tables.
NO SQL|Has no SQL.
SQL SECURITY|Whose rights count.
DEFINER|The account that created it.
INVOKER|The account that uses it.
RETURNS|Type of the result.
OUT|Value that goes out.
INOUT|Value that goes in and out.
FOR EACH ROW|Runs for each changed row.
ON SCHEDULE|When it runs.
ON SCHEDULE EVERY|Runs again and again, at this interval.
ON SCHEDULE AT|Runs once, at this time.
EVERY|Again and again, at this interval.
AT|Once, at this time.
STARTS|Not before this time.
ENDS|Not after this time.
ON COMPLETION PRESERVE|The event stays after its last run.
ON COMPLETION NOT PRESERVE|The event disappears after its last run.
ENABLE|Turned on.
DISABLE|Turned off.
CONTINUE HANDLER FOR|After this error, run a statement and go on.
EXIT HANDLER FOR|After this error, run a statement and leave the block.
CURSOR FOR|Goes through the rows of this query.
CONDITION FOR|Name for an error.
SQLEXCEPTION|Any error.
SQLWARNING|Any warning.
NOT FOUND|No more rows.
SQLSTATE|Code of an error with five characters.
MESSAGE_TEXT|Text of the error.
UNTIL|Ends when this is true.
DO|Then run this.
IF|If this is true:
END IF|End of the condition.
END CASE|End of the choice.
END LOOP|End of the loop.
END WHILE|End of the loop.
END REPEAT|End of the loop.
MATCH|Searches words in these columns. Needs a \`FULLTEXT\` index.
AGAINST|Words to search.
IN BOOLEAN MODE|With signs such as \`+word\` and \`-word\`.
IN NATURAL LANGUAGE MODE|Like a search engine. This is the default.
WITH QUERY EXPANSION|Searches again with words of the first results.
SEPARATOR|Text between the values.
ESCAPE|Sign that makes \`%\` and \`_\` normal characters.
INFILE|The file.
LOCAL INFILE|The file on your own computer.
INTO TABLE|The table that gets the rows.
FIELDS|How the values are written.
COLUMNS|Columns.
LINES|How the lines are written.
FIELDS TERMINATED BY|Text between the values.
COLUMNS TERMINATED BY|Text between the values.
OPTIONALLY ENCLOSED BY|Quotes around texts.
ENCLOSED BY|Quotes around values.
ESCAPED BY|Sign before special characters.
LINES TERMINATED BY|End of a line.
STARTING BY|Text at the start of each line.
IGNORE 1 LINES|Skips the first line, usually the names of the columns.
ROWS|Counts rows.
RANGE|Counts by values.
UNBOUNDED PRECEDING|From the first row.
UNBOUNDED FOLLOWING|To the last row.
CURRENT ROW|The current row.
PRECEDING|Before the current row.
FOLLOWING|After the current row.
FORMAT|Form of the output.
FULL|With all details.
COUNT|How many.
WITH CHECK OPTION|Refuses rows that the view would not show.
CASCADED|Also checks the views below.
MERGE|The query of the view is merged into yours.
TEMPTABLE|The view gets a temporary table.
UNDEFINED|The server chooses.
USER|Account.
TABLE|Table.
COLUMN|Column.
VIEW|View.
PROCEDURE|Procedure.
FUNCTION|Function.
EVENT|Event.
TRIGGER|Trigger.
DATABASE|Database.
DAY|Days.
WEEK|Weeks.
MONTH|Months.
QUARTER|Quarters.
YEAR|Years.
HOUR|Hours.
MINUTE|Minutes.
SECOND|Seconds.
MICROSECOND|Microseconds.
DAY_HOUR|Days and hours, like \`'1 10'\`.
DAY_MINUTE|Days, hours and minutes.
DAY_SECOND|Days, hours, minutes and seconds.
HOUR_MINUTE|Hours and minutes, like \`'1:30'\`.
HOUR_SECOND|Hours, minutes and seconds.
MINUTE_SECOND|Minutes and seconds.
YEAR_MONTH|Years and months, like \`'1-6'\`.
BOTH|At both ends.
LEADING|At the beginning.
TRAILING|At the end.
SOURCE_HOST|Address of the source server.
SOURCE_PORT|Port of the source server.
SOURCE_USER|Account for the replication.
SOURCE_PASSWORD|Password for the replication.
SOURCE_LOG_FILE|Binary log from which it starts.
SOURCE_LOG_POS|Position in this log.
SOURCE_AUTO_POSITION|Finds the position by GTIDs.
SOURCE_SSL|Encrypts the replication.
GET_SOURCE_PUBLIC_KEY|Asks the source server for its key.
STATUS|State.
VALUE|The new rows.
OF|Only these tables.
ENABLE KEYS|Builds the indexes again. Only for MyISAM.
DISABLE KEYS|Stops the indexes while many rows are added. Only for MyISAM.
KEYS|Indexes.
GRANT OPTION|The right to pass rights on.
BYTE|Bytes instead of characters.
LANGUAGE SQL|Written in SQL. This is the default.
BEFORE INSERT|Before a row is added.
BEFORE UPDATE|Before a row is changed.
BEFORE DELETE|Before a row is deleted.
AFTER INSERT|After a row was added.
AFTER UPDATE|After a row was changed.
AFTER DELETE|After a row was deleted.
FOR|For this.
WITH|With this setting.
TABLESPACE|Tablespace: a file that holds tables.
SRID|Number of the coordinate system.
COMPACT|Rows need less space than in the old form.
REDUNDANT|The oldest form of rows.
DYNAMIC|Long values stand outside of the row. This is the default.
COMPRESSED|Rows are compressed.
KEY_BLOCK_SIZE|Size of a compressed page in KB.
CHANNEL|Name of the replication channel.
RETURN|Gives back this value.
AT TIME ZONE|In this time zone.
AS OF|At this time.
MAX_QUERIES_PER_HOUR|How many statements the account can send in an hour.
MAX_USER_CONNECTIONS|How many connections the account can have.
FAILED_LOGIN_ATTEMPTS|After how many wrong passwords in a row the account is locked.
PASSWORD_LOCK_TIME|For how many days it is then locked.
PASSWORD HISTORY|How many old passwords cannot be used again.
CURRENT|The current one.
USING BTREE|A sorted index. This is the default.
USING HASH|A hash index. Only for tables in memory.
CHECKSUM|If a checksum is kept.
NULLS FIRST|\`NULL\` first.`);
export const PHRASES = pairs(`MEMBER OF|If the value is in the JSON array.
SOUNDS LIKE|If both words sound alike in English.`);
export const TYPES = pairs(`TINYINT|Whole number from -128 to 127, unsigned up to 255.
SMALLINT|Whole number from -32,768 to 32,767, unsigned up to 65,535.
MEDIUMINT|Whole number up to about 8 million, unsigned 16 million.
INT|Whole number up to about 2.1 billion, unsigned 4.2 billion.
INTEGER|Whole number up to about 2.1 billion, unsigned 4.2 billion.
BIGINT|Whole number up to about 9 quintillion.
SERIAL|Short for \`BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE\`.
BOOL|True or false, saved as the number 1 or 0.
BOOLEAN|True or false, saved as the number 1 or 0.
BIT|Bits.
DECIMAL|Exact number with decimal places. Right for money.
DEC|Exact number with decimal places. Right for money.
NUMERIC|Exact number with decimal places. Right for money.
FIXED|Exact number with decimal places. Right for money.
FLOAT|Number with about 7 exact digits. Not for money.
DOUBLE|Number with about 15 exact digits. Not for money.
DOUBLE PRECISION|Number with about 15 exact digits. Not for money.
REAL|Number with about 15 exact digits. Not for money.
CHAR|Text with a fixed length, up to 255 characters.
VARCHAR|Text up to a length.
NCHAR|Text with a fixed length, in UTF-8.
NVARCHAR|Text up to a length, in UTF-8.
BINARY|Bytes with a fixed length.
VARBINARY|Bytes up to a length.
TINYTEXT|Text up to 255 bytes.
TEXT|Text up to 65,535 bytes.
MEDIUMTEXT|Text up to 16 MB.
LONGTEXT|Text up to 4 GB.
TINYBLOB|Bytes, up to 255.
BLOB|Bytes, up to 65,535.
MEDIUMBLOB|Bytes, up to 16 MB.
LONGBLOB|Bytes, up to 4 GB.
ENUM|One of these texts.
SET|Any of these texts, several at once.
DATE|Date.
TIME|Time of day, or a duration up to 838 hours.
DATETIME|Date and time, without a time zone.
TIMESTAMP|Moment, converted between the time zone of the connection and UTC. Ends in January 2038.
YEAR|Year.
JSON|JSON, checked when it is written.
VECTOR|List of numbers, for example for AI search. New in MySQL 9.
GEOMETRY|Any shape.
POINT|Point.
LINESTRING|Line.
POLYGON|Polygon.
MULTIPOINT|Several points.
MULTILINESTRING|Several lines.
MULTIPOLYGON|Several polygons.
GEOMETRYCOLLECTION|Several shapes.
GEOMCOLLECTION|Several shapes.`);
export const SETTINGS = pairs(`activate_all_roles_on_login|If all roles are active after the login.
auto_increment_increment|Step between two numbers of \`AUTO_INCREMENT\`.
auto_increment_offset|First number of \`AUTO_INCREMENT\`.
autocommit|If each statement is saved at once.
back_log|How many new connections can wait.
basedir|Folder with the program.
big_tables|If temporary tables go to the disk.
bind_address|Address on which the server listens. \`127.0.0.1\` means only this computer, \`*\` every address.
binlog_cache_size|Memory for changes of a transaction before they go to the binary log.
binlog_encryption|If the binary logs are encrypted.
binlog_expire_logs_seconds|After how many seconds old binary logs are deleted.
binlog_format|Form of the binary log. Deprecated: it is always \`ROW\`.
binlog_row_image|Which columns are in the binary log.
character_set_client|Character set of the statements that you send.
character_set_connection|Character set in which the server works with your texts.
character_set_database|Character set of the current database.
character_set_results|Character set of the results.
character_set_server|Character set for new databases.
collation_connection|Collation of this connection.
collation_database|Collation of the current database.
collation_server|Collation for new databases.
connect_timeout|How many seconds a login can take.
cte_max_recursion_depth|How often a recursive query can repeat.
datadir|Folder with the data.
default_authentication_plugin|Method for new passwords. Removed in MySQL 8.4: use \`authentication_policy\`.
authentication_policy|Allowed methods for the login.
default_password_lifetime|After how many days passwords expire. 0 means never.
default_storage_engine|Storage engine for new tables.
default_time_zone|Time zone of the server.
event_scheduler|If events run.
expire_logs_days|Removed. Use \`binlog_expire_logs_seconds\`.
explicit_defaults_for_timestamp|If \`TIMESTAMP\` columns behave like others.
foreign_key_checks|If foreign keys are checked.
general_log|If all statements are logged. Slows the server down.
general_log_file|File for the log of all statements.
group_concat_max_len|Longest result of \`GROUP_CONCAT()\`. Longer texts are cut off.
gtid_mode|If transactions get unique numbers.
enforce_gtid_consistency|If only statements are allowed that work with GTIDs.
host_cache_size|How many computers the server remembers.
init_connect|Statement that runs for each new connection.
innodb_autoinc_lock_mode|How \`AUTO_INCREMENT\` is locked.
innodb_buffer_pool_instances|Number of parts of the InnoDB memory.
innodb_buffer_pool_size|Memory for data and indexes of InnoDB. The most important setting for speed.
innodb_dedicated_server|If InnoDB uses most of the memory of the computer.
innodb_file_per_table|If each table has its own file.
innodb_flush_log_at_trx_commit|When changes go to the disk. 1 is safe, 2 and 0 are faster, but can lose the last second.
innodb_flush_method|How InnoDB writes to the disk.
innodb_io_capacity|How many disk operations InnoDB can use in the background.
innodb_lock_wait_timeout|How many seconds a transaction waits for a locked row.
innodb_log_buffer_size|Memory for the log of InnoDB.
innodb_log_file_size|Removed. Use \`innodb_redo_log_capacity\`.
innodb_print_all_deadlocks|If all deadlocks go to the error log.
innodb_redo_log_capacity|Space for the redo log.
innodb_strict_mode|If InnoDB reports errors instead of warnings.
innodb_thread_concurrency|How many threads work in InnoDB at once.
interactive_timeout|After how many seconds an idle console is closed.
join_buffer_size|Memory for joins without an index.
key_buffer_size|Memory for indexes of MyISAM.
lc_time_names|Language for the names of days and months.
local_infile|If \`LOAD DATA LOCAL\` is allowed.
lock_wait_timeout|How many seconds a statement waits for a locked table.
log_bin|If there is a binary log, and its name.
log_bin_trust_function_creators|If functions are allowed that could disturb the replication.
log_error|File for errors.
log_error_verbosity|How much goes to the error log, from 1 to 3.
log_output|Where the logs go: \`FILE\` or \`TABLE\`.
log_queries_not_using_indexes|If the slow log has queries without an index.
log_replica_updates|If a replica writes what it copies into its own binary log.
long_query_time|After how many seconds a query counts as slow.
lower_case_table_names|If upper and lower case count in table names. Can only be set when the server is new.
max_allowed_packet|Largest statement or row.
max_binlog_size|Size at which a new binary log starts.
max_connect_errors|After how many errors a computer is blocked.
max_connections|How many connections are allowed at once.
max_execution_time|After how many milliseconds a \`SELECT\` is stopped.
max_heap_table_size|Largest table in memory.
max_user_connections|How many connections one account can have.
mysqlx_port|Port of the X protocol. Normally 33060.
mysqlx_bind_address|Address for the X protocol.
mysql_native_password|If the old login method is allowed. Removed in MySQL 9.
net_buffer_length|First size of the memory for a connection.
net_read_timeout|How many seconds the server waits for data.
net_write_timeout|How many seconds the server waits when it sends.
open_files_limit|How many files the server can open.
optimizer_switch|Which tricks the optimizer can use.
performance_schema|If the server measures itself.
pid_file|File with the number of the process.
plugin_dir|Folder with the plugins.
port|Port. Normally 3306.
query_cache_size|Removed in MySQL 8.0, together with the query cache.
query_cache_type|Removed in MySQL 8.0, together with the query cache.
read_buffer_size|Memory for reading a whole table.
read_only|If only administrators and the replication can write.
super_read_only|If nobody except the replication can write.
read_rnd_buffer_size|Memory for reading rows after sorting.
relay_log|Name of the relay logs of a replica.
replica_parallel_workers|How many threads apply copied changes.
require_secure_transport|If only encrypted connections are allowed.
secure_file_priv|Only folder for \`LOAD DATA\` and \`INTO OUTFILE\`. Empty means any folder, \`NULL\` means none.
server_id|Number of this server in the replication.
skip_grant_tables|Everyone can log in without a password and has all rights!
skip_log_bin|Turns the binary log off.
skip_name_resolve|If accounts are only checked by address, not by name.
skip_networking|If only connections on this computer are allowed.
slow_query_log|If slow queries are logged.
slow_query_log_file|File for slow queries.
socket|File for connections on this computer.
sort_buffer_size|Memory for sorting, for each connection.
sql_auto_is_null|Old behavior of \`IS NULL\` after an \`INSERT\`.
sql_log_bin|If the changes of this connection go to the binary log.
sql_mode|Rules of the server, for example how strict it is.
sql_notes|If notes are counted as warnings.
sql_require_primary_key|If each new table needs a main key.
sql_safe_updates|If \`UPDATE\` and \`DELETE\` need a key or \`LIMIT\`.
sql_select_limit|Most rows of a \`SELECT\`.
ssl_ca|File with the certificate authority.
ssl_cert|File with the certificate.
ssl_key|File with the secret key.
sync_binlog|After how many changes the binary log goes to the disk. 1 is safe.
table_definition_cache|How many table descriptions are kept.
table_open_cache|How many open tables are kept.
thread_cache_size|How many threads are kept for new connections.
time_zone|Time zone of this connection.
tls_version|Allowed versions of TLS.
tmp_table_size|Largest temporary table in memory.
tmpdir|Folder for temporary files.
transaction_isolation|How much transactions see of others.
transaction_read_only|If transactions can only read.
tx_isolation|Removed. Use \`transaction_isolation\`.
unique_checks|If unique keys are checked.
user|System account that runs the server.
version|Version of the server.
version_comment|Edition of the server.
wait_timeout|After how many seconds an idle connection is closed.
warning_count|How many warnings the last statement had.
hostname|Name of the computer.
password|Password. Everyone who can read this file can read it.
host|Address of the server.
database|Database that is chosen at the start.
default_character_set|Character set of the connection.
prompt|Text before the input.
pager|Program that shows the results.
safe_updates|Allows \`UPDATE\` and \`DELETE\` only with a key or \`LIMIT\`.
auto_rehash|If names are completed with the Tab key.
quick|Prints rows at once instead of collecting them.
single_transaction|Reads all tables as they were at one moment.
quote_names|Puts names into backquotes.
symbolic_links|If tables can be links. Deprecated.`);
/** Sections of `my.cnf`. */
export const SECTIONS = pairs(`mysqld|Settings of the server.
server|Settings of the server.
mysqld_safe|Settings of the script \`mysqld_safe\`, which starts the server.
client|Settings of all client programs.
mysql|Settings of the program \`mysql\`.
mysqldump|Settings of \`mysqldump\`.
mysqladmin|Settings of \`mysqladmin\`.
mysqlimport|Settings of \`mysqlimport\`.
mysqlcheck|Settings of \`mysqlcheck\`.
mysqlshow|Settings of \`mysqlshow\`.
mysqlbinlog|Settings of \`mysqlbinlog\`.
mysqlsh|Settings of MySQL Shell.`);
/** Commands of the program `mysql` after a backslash. */
export const CLIENT = pairs(`?|Shows the help.
c|Drops the statement that you are writing.
r|Connects again.
d|Sets the sign that ends a statement.
e|Opens the statement in an editor.
G|Sends the statement and shows each row vertically.
q|Ends the program.
g|Sends the statement.
h|Shows the help.
n|Turns the pager off.
t|Stops writing into the file.
P|Shows results in a program such as \`less\`.
p|Shows the statement that you are writing.
R|Changes the prompt.
#|Reads the names for the Tab key again.
.|Runs the statements of a file.
s|Shows the state of the connection.
!|Runs a command of the system.
T|Also writes everything into a file.
u|Chooses the database.
C|Changes the character set.
W|Shows warnings after each statement.
w|Shows no warnings after each statement.
x|Resets the connection.`);
/** Number, meaning, advice. */
export const ERRORS = pairs(`1005|Cannot create the table|Often a foreign key: both columns need the same type, and the other column needs an index. \`SHOW ENGINE INNODB STATUS\` tells more.
1006|Cannot create the database|Look at the rights of the data folder and the free space.
1007|The database exists already|Use \`CREATE DATABASE IF NOT EXISTS\`, or another name.
1008|The database does not exist|Use \`DROP DATABASE IF EXISTS\`, or look at \`SHOW DATABASES\`.
1040|Too many connections|Close connections that are not used, for example with a pool in your program, or raise \`max_connections\`.
1044|This account has no rights for the database|An administrator must run \`GRANT ... ON database.* TO account\`.
1045|Login refused|Wrong user name or password, or no account for the computer from which you connect. \`'user'@'localhost'\` and \`'user'@'%'\` are two accounts. If the message says \`using password: NO\`, add \`-p\`.
1046|No database chosen|Run \`USE name;\`, or write \`database.table\`.
1048|The column must not be NULL|Give a value, or change the column.
1049|Unknown database|Look at \`SHOW DATABASES\`. The name can depend on upper and lower case.
1050|The table exists already|Use \`CREATE TABLE IF NOT EXISTS\`, or another name.
1051|Unknown table|Use \`DROP TABLE IF EXISTS\`, or look at \`SHOW TABLES\`.
1052|The column is in several tables|Write the table before it: \`users.id\`.
1054|Unknown column|Check the name with \`DESCRIBE table\`. Texts need single quotes. An alias of \`SELECT\` does not work in \`WHERE\`.
1055|A column is not in GROUP BY|Add it to \`GROUP BY\`, or use a function such as \`MAX()\` or \`ANY_VALUE()\`.
1062|This key exists already|The value must be unique. Use another value, or \`INSERT ... ON DUPLICATE KEY UPDATE\`.
1064|Mistake in the statement|Look at the text after \`near\`: the mistake is directly before it. Often it is a missing comma or quote, or a reserved word as a name.
1066|The table name is used twice|Give each its own alias.
1067|Wrong default value|Often a date with zeros such as \`0000-00-00\`, which the strict mode refuses.
1068|Several primary keys|A table has only one. For several columns, write \`PRIMARY KEY (a, b)\`.
1071|The key is too long|InnoDB allows 3072 bytes. Index only the beginning: \`KEY (name(191))\`.
1075|Wrong AUTO_INCREMENT column|There can be only one, and it must be a key.
1093|The table is changed and read at once|Put the subquery into another one: \`FROM (SELECT ...) AS t\`.
1114|The table is full|Look at the free space of the disk, or at \`tmp_table_size\`.
1115|Unknown character set|Look at \`SHOW CHARACTER SET\`. Older servers do not know newer ones.
1118|The row is too large|Turn long \`VARCHAR\` columns into \`TEXT\`.
1130|This computer is not allowed to connect|Create an account for it, such as \`'user'@'192.168.1.%'\`.
1136|The number of values does not fit|Count the columns and the values.
1142|This account has no right for the statement|An administrator must run \`GRANT\`.
1146|The table does not exist|Look at \`SHOW TABLES\`. On Linux, upper and lower case count.
1153|The statement is too large|Raise \`max_allowed_packet\` at the server and the client.
1175|Safe updates are on|Add a \`WHERE\` with a key, or a \`LIMIT\`, or run \`SET sql_safe_updates = 0;\`.
1205|Waited too long for a lock|Another transaction holds the row. Look at \`SHOW PROCESSLIST\`. Keep transactions short and try again.
1213|Deadlock|Two transactions waited for each other, and MySQL undid this one. Run it again. Change tables always in the same order.
1215|Cannot add the foreign key|Both columns need the same type, and the other column needs an index.
1216|A foreign key fails|The row in the other table is missing.
1217|A foreign key fails|Other rows still use this row.
1227|A special right is missing|The message names the right, for example \`SUPER\` or \`SYSTEM_VARIABLES_ADMIN\`.
1236|The replica cannot read the binary log|Often the source has deleted the log already. Set the replica up again.
1251|The client does not know the login method|Update the client or its library, so that it knows \`caching_sha2_password\`.
1264|The number is too large for the column|Use a larger type, such as \`BIGINT\`.
1265|The value does not fit and is cut off|Often a value that the \`ENUM\` does not have, or a text for a number.
1267|Different collations|Give both columns the same collation, or write \`COLLATE utf8mb4_0900_ai_ci\`.
1273|Unknown collation|Often a dump of a newer server. \`utf8mb4_0900_ai_ci\` exists since MySQL 8.0.
1290|The server does not allow this|The message names the setting, often \`--secure-file-priv\` or \`--read-only\`.
1292|Wrong date or number|Write dates like \`2026-01-31\`.
1305|The function or procedure does not exist|Check the name. Built-in functions often need \`(\` directly after the name.
1356|The view is broken|A table or column of its query is missing.
1364|The column has no default value|Give a value, or set a default.
1366|Wrong value for the column|Often an emoji in a column with the old \`utf8\`. Use \`utf8mb4\`.
1396|Creating or deleting the account failed|It exists already, or does not exist. Look at \`SELECT user, host FROM mysql.user;\`.
1406|The text is too long for the column|Make the column longer.
1410|GRANT cannot create accounts|Run \`CREATE USER\` first.
1418|The function needs DETERMINISTIC|Add \`DETERMINISTIC\`, \`NO SQL\` or \`READS SQL DATA\`.
1419|SUPER is missing for the trigger or function|An administrator can set \`log_bin_trust_function_creators\`.
1451|Other rows still use this row|Delete those first, or use \`ON DELETE CASCADE\`.
1452|The row in the other table is missing|Add it first.
1524|The login method is not loaded|Often \`mysql_native_password\`, which MySQL 9 does not have. Use \`caching_sha2_password\`.
1698|Login refused for root|On Debian and Ubuntu, root logs in through the system: \`sudo mysql\`.
1819|The password is too weak|Use a longer one with upper and lower case, digits and signs. The rules are in \`SHOW VARIABLES LIKE 'validate_password%'\`.
1820|A new password is needed first|Run \`ALTER USER USER() IDENTIFIED BY 'new password';\`.
1822|The other table has no index for the foreign key|Add an index or key to the other column.
1826|The name of the foreign key exists already|Names of foreign keys are unique in the whole database.
1846|The change does not work this way|Try \`ALGORITHM=COPY\`, or leave \`ALGORITHM\` and \`LOCK\` out.
2002|No connection through the socket|The server does not run, or its socket is elsewhere. Look at \`systemctl status mysql\`. With \`-h 127.0.0.1\`, the client uses the network.
2003|No connection to the server|The server does not run, a firewall blocks port 3306, or \`bind_address\` allows only the own computer.
2005|Unknown computer|Check the name after \`-h\`.
2006|The server has gone away|The connection was idle for too long (\`wait_timeout\`), the statement was too large (\`max_allowed_packet\`), or the server restarted.
2013|Connection lost during the query|The query took too long, or the network failed.
2026|Encryption failed|Look at the certificates and \`--ssl-mode\`.
2054|The server asks for an unknown login method|Update the client or its library, so that it knows \`caching_sha2_password\`.
2059|The login method cannot be loaded|Update the client, so that it knows \`caching_sha2_password\`.
2061|The login needs a secure connection|Use TLS, or add \`--get-server-public-key\`.`);
/** Words that need backquotes as names. */
export const RESERVED = new Set('ACCESSIBLE ADD ALL ALTER ANALYZE AND AS ASC ASENSITIVE BEFORE BETWEEN BIGINT BINARY BLOB BOTH BY CALL CASCADE CASE CHANGE CHAR CHARACTER CHECK COLLATE COLUMN CONDITION CONSTRAINT CONTINUE CONVERT CREATE CROSS CUBE CUME_DIST CURRENT_DATE CURRENT_TIME CURRENT_TIMESTAMP CURRENT_USER CURSOR DATABASE DATABASES DAY_HOUR DAY_MICROSECOND DAY_MINUTE DAY_SECOND DEC DECIMAL DECLARE DEFAULT DELAYED DELETE DENSE_RANK DESC DESCRIBE DETERMINISTIC DISTINCT DISTINCTROW DIV DOUBLE DROP DUAL EACH ELSE ELSEIF EMPTY ENCLOSED ESCAPED EXCEPT EXISTS EXIT EXPLAIN EXTERNAL FALSE FETCH FIRST_VALUE FLOAT FLOAT4 FLOAT8 FOR FORCE FOREIGN FROM FULLTEXT FUNCTION GENERATED GET GRANT GROUP GROUPING GROUPS HAVING HIGH_PRIORITY HOUR_MICROSECOND HOUR_MINUTE HOUR_SECOND IF IGNORE IN INDEX INFILE INNER INOUT INSENSITIVE INSERT INT INT1 INT2 INT3 INT4 INT8 INTEGER INTERSECT INTERVAL INTO IO_AFTER_GTIDS IO_BEFORE_GTIDS IS ITERATE JOIN JSON_TABLE KEY KEYS KILL LAG LAST_VALUE LATERAL LEAD LEADING LEAVE LEFT LIBRARY LIKE LIMIT LINEAR LINES LOAD LOCALTIME LOCALTIMESTAMP LOCK LONG LONGBLOB LONGTEXT LOOP LOW_PRIORITY MATCH MAXVALUE MEDIUMBLOB MEDIUMINT MEDIUMTEXT MIDDLEINT MINUTE_MICROSECOND MINUTE_SECOND MOD MODIFIES NATURAL NOT NO_WRITE_TO_BINLOG NTH_VALUE NTILE NULL NUMERIC OF ON OPTIMIZE OPTIMIZER_COSTS OPTION OPTIONALLY OR ORDER OUT OUTER OUTFILE OVER PARTITION PERCENT_RANK PRECISION PRIMARY PROCEDURE PURGE QUALIFY RANGE RANK READ READS READ_WRITE REAL RECURSIVE REFERENCES REGEXP RELEASE RENAME REPEAT REPLACE REQUIRE RESIGNAL RESTRICT RETURN REVOKE RIGHT RLIKE ROW ROWS ROW_NUMBER SCHEMA SCHEMAS SECOND_MICROSECOND SELECT SENSITIVE SEPARATOR SET SHOW SIGNAL SMALLINT SPATIAL SPECIFIC SQL SQLEXCEPTION SQLSTATE SQLWARNING SQL_BIG_RESULT SQL_CALC_FOUND_ROWS SQL_SMALL_RESULT SSL STARTING STORED STRAIGHT_JOIN SYSTEM TABLE TABLESAMPLE TERMINATED THEN TINYBLOB TINYINT TINYTEXT TO TRAILING TRIGGER TRUE UNDO UNION UNIQUE UNLOCK UNSIGNED UPDATE USAGE USE USING UTC_DATE UTC_TIME UTC_TIMESTAMP VALUES VARBINARY VARCHAR VARCHARACTER VARYING VIRTUAL WHEN WHERE WHILE WINDOW WITH WRITE XOR YEAR_MONTH ZEROFILL'.split(' '));
/** Functions that need `(` directly after the name. */
export const TIGHT = new Set('ADDDATE BIT_AND BIT_OR BIT_XOR CAST COUNT CURDATE CURTIME DATE_ADD DATE_SUB EXTRACT GROUP_CONCAT JSON_ARRAYAGG JSON_DUALITY_OBJECT JSON_OBJECTAGG MAX MID MIN NOW POSITION SESSION_USER STD STDDEV STDDEV_POP STDDEV_SAMP ST_COLLECT SUBDATE SUBSTR SUBSTRING SUM SYSDATE SYSTEM_USER TRIM VARIANCE VAR_POP VAR_SAMP'.split(' '));
/** All words of the language. */
export const LEXICON = new Set([...RESERVED, ...TIGHT, ...'ABSENT ACCOUNT ACTION ACTIVE ADMIN AFTER AGAINST AGGREGATE ALGORITHM ALLOW_MISSING_FILES ALWAYS ANY ARRAY ASCII ASSIGN_GTIDS_TO_ANONYMOUS_TRANSACTIONS AT ATTRIBUTE AUTHENTICATION AUTO AUTOEXTEND_SIZE AUTO_INCREMENT AUTO_REFRESH AUTO_REFRESH_SOURCE AVG AVG_ROW_LENGTH BACKUP BEGIN BERNOULLI BINLOG BIT BLOCK BOOL BOOLEAN BTREE BUCKETS BULK BYTE CACHE CASCADED CATALOG_NAME CHAIN CHALLENGE_RESPONSE CHANGED CHANNEL CHARSET CHECKSUM CIPHER CLASS_ORIGIN CLIENT CLONE CLOSE COALESCE CODE COLLATION COLUMNS COLUMN_FORMAT COLUMN_NAME COMMENT COMMIT COMMITTED COMPACT COMPLETION COMPONENT COMPRESSED COMPRESSION CONCURRENT CONNECTION CONSISTENT CONSTRAINT_CATALOG CONSTRAINT_NAME CONSTRAINT_SCHEMA CONTAINS CONTEXT CPU CURRENT CURSOR_NAME DATA DATAFILE DATE DATETIME DAY DEALLOCATE DEFAULT_AUTH DEFINER DEFINITION DELAY_KEY_WRITE DESCRIPTION DIAGNOSTICS DIRECTORY DISABLE DISCARD DISK DO DUALITY DUMPFILE DUPLICATE DYNAMIC ENABLE ENCRYPTION END ENDS ENFORCED ENGINE ENGINES ENGINE_ATTRIBUTE ENUM ERROR ERRORS ESCAPE EVENT EVENTS EVERY EXCHANGE EXCLUDE EXECUTE EXPANSION EXPIRE EXPORT EXTENDED EXTENT_SIZE EXTERNAL_FORMAT FACTOR FAILED_LOGIN_ATTEMPTS FAST FAULTS FIELDS FILE FILES FILE_BLOCK_SIZE FILE_FORMAT FILE_NAME FILE_PATTERN FILE_PREFIX FILTER FINISH FIRST FIXED FLUSH FOLLOWING FOLLOWS FORMAT FOUND FULL GENERAL GENERATE GEOMCOLLECTION GEOMETRY GEOMETRYCOLLECTION GET_FORMAT GET_SOURCE_PUBLIC_KEY GLOBAL GRANTS GROUP_REPLICATION GTIDS GTID_ONLY GUIDED HANDLER HASH HEADER HELP HISTOGRAM HISTORY HOST HOSTS HOUR IDENTIFIED IGNORE_SERVER_IDS IMPORT INACTIVE INDEXES INITIAL INITIAL_SIZE INITIATE INSERT_METHOD INSTALL INSTANCE INVISIBLE INVOKER IO IO_THREAD IPC ISOLATION ISSUER JSON JSON_VALUE KEYRING KEY_BLOCK_SIZE LANGUAGE LAST LEAVES LESS LEVEL LINESTRING LIST LOCAL LOCKED LOCKS LOG LOGFILE LOGS MANUAL MASKING MASTER MATERIALIZED MAX_CONNECTIONS_PER_HOUR MAX_QUERIES_PER_HOUR MAX_ROWS MAX_SIZE MAX_UPDATES_PER_HOUR MAX_USER_CONNECTIONS MEDIUM MEMBER MEMORY MERGE MESSAGE_TEXT MICROSECOND MIGRATE MINUTE MIN_ROWS MODE MODIFY MONTH MULTILINESTRING MULTIPOINT MULTIPOLYGON MUTEX MYSQL_ERRNO NAME NAMES NATIONAL NCHAR NDB NDBCLUSTER NESTED NETWORK_NAMESPACE NEVER NEW NEXT NO NODEGROUP NONE NOWAIT NO_WAIT NULLS NUMBER NVARCHAR OFF OFFSET OJ OLD ONE ONLY OPEN OPTIONAL OPTIONS ORDINALITY ORGANIZATION OTHERS OWNER PACK_KEYS PAGE PARALLEL PARAMETERS PARSER PARSE_TREE PARTIAL PARTITIONING PARTITIONS PASSWORD PASSWORD_LOCK_TIME PATH PERSIST PERSIST_ONLY PHASE PLUGIN PLUGINS PLUGIN_DIR POINT POLICY POLYGON PORT PRECEDES PRECEDING PREPARE PRESERVE PREV PRIVILEGES PRIVILEGE_CHECKS_USER PROCESS PROCESSLIST PROFILE PROFILES PROXY QUARTER QUERY QUICK RANDOM READ_ONLY REBUILD RECOVER REDO_BUFFER_SIZE REDUNDANT REFERENCE REGISTRATION RELATIONAL RELAY RELAYLOG RELAY_LOG_FILE RELAY_LOG_POS RELAY_THREAD RELOAD REMOVE REORGANIZE REPAIR REPEATABLE REPLICA REPLICAS REPLICATE_DO_DB REPLICATE_DO_TABLE REPLICATE_IGNORE_DB REPLICATE_IGNORE_TABLE REPLICATE_REWRITE_DB REPLICATE_WILD_DO_TABLE REPLICATE_WILD_IGNORE_TABLE REPLICATION REQUIRE_ROW_FORMAT REQUIRE_TABLE_PRIMARY_KEY_CHECK RESET RESOURCE RESPECT RESTART RESTORE RESUME RETAIN RETURNED_SQLSTATE RETURNING RETURNS REUSE REVERSE ROLE ROLLBACK ROLLUP ROTATE ROUTINE ROW_COUNT ROW_FORMAT RTREE S3 SAVEPOINT SCHEDULE SCHEMA_NAME SECOND SECONDARY SECONDARY_ENGINE SECONDARY_ENGINE_ATTRIBUTE SECONDARY_LOAD SECONDARY_UNLOAD SECURITY SERIAL SERIALIZABLE SERVER SESSION SETS SHARE SHUTDOWN SIGNED SIMPLE SKIP SLAVE SLOW SNAPSHOT SOCKET SOME SONAME SOUNDS SOURCE SOURCE_AUTO_POSITION SOURCE_BIND SOURCE_COMPRESSION_ALGORITHMS SOURCE_CONNECTION_AUTO_FAILOVER SOURCE_CONNECT_RETRY SOURCE_DELAY SOURCE_HEARTBEAT_PERIOD SOURCE_HOST SOURCE_LOG_FILE SOURCE_LOG_POS SOURCE_PASSWORD SOURCE_PORT SOURCE_PUBLIC_KEY_PATH SOURCE_RETRY_COUNT SOURCE_SSL SOURCE_SSL_CA SOURCE_SSL_CAPATH SOURCE_SSL_CERT SOURCE_SSL_CIPHER SOURCE_SSL_CRL SOURCE_SSL_CRLPATH SOURCE_SSL_KEY SOURCE_SSL_VERIFY_SERVER_CERT SOURCE_TLS_CIPHERSUITES SOURCE_TLS_VERSION SOURCE_USER SOURCE_ZSTD_COMPRESSION_LEVEL SQL_AFTER_GTIDS SQL_AFTER_MTS_GAPS SQL_BEFORE_GTIDS SQL_BUFFER_RESULT SQL_NO_CACHE SQL_THREAD SQL_TSI_DAY SQL_TSI_HOUR SQL_TSI_MINUTE SQL_TSI_MONTH SQL_TSI_QUARTER SQL_TSI_SECOND SQL_TSI_WEEK SQL_TSI_YEAR SRID STACKED START STARTS STATS_AUTO_RECALC STATS_PERSISTENT STATS_SAMPLE_PAGES STATUS STOP STORAGE STREAM STRICT_LOAD STRING SUBCLASS_ORIGIN SUBJECT SUBPARTITION SUBPARTITIONS SUPER SUSPEND SWAPS SWITCHES TABLES TABLESPACE TABLE_CHECKSUM TABLE_NAME TEMPORARY TEMPTABLE TEXT THAN THREAD_PRIORITY TIES TIME TIMESTAMP TIMESTAMPADD TIMESTAMPDIFF TLS TRANSACTION TRIGGERS TRUNCATE TYPE TYPES UNBOUNDED UNCOMMITTED UNDEFINED UNDOFILE UNDO_BUFFER_SIZE UNICODE UNINSTALL UNKNOWN UNREGISTER UNTIL UPGRADE URI URL USER USER_RESOURCES USE_FRM VALIDATE VALIDATION VALUE VARIABLES VCPU VECTOR VERIFY_KEY_CONSTRAINTS VIEW VISIBLE WAIT WARNINGS WEEK WEIGHT_STRING WITHOUT WORK WRAPPER X509 XA XID XML YEAR ZONE'.split(' ')]);
/** All settings of the server, also those without a description here. */
export const SERVER_SETTINGS = new Set('Aborted_clients Aborted_connects Acl_cache_items_count Binlog_cache_disk_use Binlog_cache_use Binlog_stmt_cache_disk_use Binlog_stmt_cache_use Bytes_received Bytes_sent Com Com_stmt_reprepare Compression Compression_algorithm Compression_level Connection_errors_accept Connection_errors_internal Connection_errors_max_connections Connection_errors_peer_address Connection_errors_select Connection_errors_tcpwrap Connections Count_hit_query_past_connection_memory_status_limit Count_hit_query_past_global_connection_memory_status_limit Count_hit_tmp_table_size Created_tmp_disk_tables Created_tmp_files Created_tmp_tables Current_tls_ca Current_tls_capath Current_tls_cert Current_tls_cipher Current_tls_ciphersuites Current_tls_crl Current_tls_crlpath Current_tls_key Current_tls_version Delayed_errors Delayed_insert_threads Delayed_writes Deprecated_use_fk_on_non_standard_key_count Deprecated_use_fk_on_non_standard_key_last_timestamp Deprecated_use_i_s_processlist_count Deprecated_use_i_s_processlist_last_timestamp Error_log_buffered_bytes Error_log_buffered_events Error_log_expired_events Error_log_latest_write Flush_commands Global_connection_memory Handler_commit Handler_delete Handler_discover Handler_external_lock Handler_mrr_init Handler_prepare Handler_read_first Handler_read_key Handler_read_last Handler_read_next Handler_read_prev Handler_read_rnd Handler_read_rnd_next Handler_rollback Handler_savepoint Handler_savepoint_rollback Handler_update Handler_write Key_blocks_not_flushed Key_blocks_unused Key_blocks_used Key_read_requests Key_reads Key_write_requests Key_writes Last_query_cost Last_query_partial_plans Locked_connects Max_execution_time_exceeded Max_execution_time_set Max_execution_time_set_failed Max_used_connections Max_used_connections_time Not_flushed_delayed_rows Ongoing_anonymous_gtid_violating_transaction_count Ongoing_anonymous_transaction_count Ongoing_automatic_gtid_violating_transaction_count Open_files Open_streams Open_table_definitions Open_tables Opened_files Opened_table_definitions Opened_tables Prepared_stmt_count Queries Questions Replica_open_temp_tables Replica_rows_last_search_algorithm_used Resource_group_supported Rsa_public_key Secondary_engine_execution_count Select_full_join Select_full_range_join Select_range Select_range_check Select_scan Slave_open_temp_tables Slave_rows_last_search_algorithm_used Slow_launch_threads Slow_queries Sort_merge_passes Sort_range Sort_rows Sort_scan Ssl_accept_renegotiates Ssl_accepts Ssl_callback_cache_hits Ssl_cipher Ssl_cipher_list Ssl_client_connects Ssl_connect_renegotiates Ssl_ctx_verify_depth Ssl_ctx_verify_mode Ssl_default_timeout Ssl_finished_accepts Ssl_finished_connects Ssl_server_not_after Ssl_server_not_before Ssl_session_cache_hits Ssl_session_cache_misses Ssl_session_cache_mode Ssl_session_cache_overflows Ssl_session_cache_size Ssl_session_cache_timeout Ssl_session_cache_timeouts Ssl_sessions_reused Ssl_used_session_cache_entries Ssl_verify_depth Ssl_verify_mode Ssl_version Table_locks_immediate Table_locks_waited Table_open_cache_hits Table_open_cache_misses Table_open_cache_overflows Table_open_cache_triggers_hits Table_open_cache_triggers_misses Table_open_cache_triggers_overflows Tc_log_max_pages_used Tc_log_page_size Tc_log_page_waits Telemetry_logs_supported Telemetry_metrics_supported Telemetry_traces_supported Threads_cached Threads_connected Threads_created Threads_running Tls_library_version Tls_sni_server_name Uptime Uptime_since_flush_status activate_all_roles_on_login activate_mandatory_roles admin_address admin_port allow_suspicious_udfs ansi authentication_policy auto_generate_certs auto_increment_increment auto_increment_offset autocommit automatic_sp_privileges back_log basedir big_tables bind_address binlog_cache_size binlog_checksum binlog_direct_non_transactional_updates binlog_do_db binlog_encryption binlog_error_action binlog_expire_logs_auto_purge binlog_expire_logs_seconds binlog_format binlog_group_commit_sync_delay binlog_group_commit_sync_no_delay_count binlog_gtid_simple_recovery binlog_ignore_db binlog_max_flush_queue_time binlog_order_commits binlog_rotate_encryption_master_key_at_startup binlog_row_event_max_size binlog_row_image binlog_row_metadata binlog_row_value_options binlog_rows_query_log_events binlog_stmt_cache_size binlog_transaction_compression binlog_transaction_compression_level_zstd binlog_transaction_dependency_history_size block_encryption_mode build_id bulk_insert_buffer_size character_set_client character_set_connection character_set_database character_set_filesystem character_set_results character_set_server character_set_system character_sets_dir check_proxy_users chroot collation_connection collation_database collation_server completion_type concurrent_insert connect_timeout connection_memory_chunk_size connection_memory_limit connection_memory_status_limit console container_aware core_file create_admin_listener_thread cte_max_recursion_depth datadir debug_sync_timeout default_collation_for_utf8mb4 default_password_lifetime default_storage_engine default_table_encryption default_time_zone default_tmp_storage_engine default_week_format delay_key_write delayed_insert_limit delayed_insert_timeout delayed_queue_size disabled_storage_engines disconnect_on_expired_password div_precision_increment early_plugin_load enable_secondary_engine_statistics end_markers_in_json enforce_gtid_consistency eq_range_index_dive_limit error_count event_scheduler exit_info explain_format explain_json_format_version explicit_defaults_for_timestamp external_locking external_table_secondary_storage_engine external_table_storage_engine external_user flush flush_time foreign_key_checks ft_boolean_syntax ft_max_word_len ft_min_word_len ft_query_expansion_limit ft_stopword_file gdb general_log general_log_file generated_random_password_length global_connection_memory_limit global_connection_memory_status_limit global_connection_memory_tracking group_concat_max_len group_replication_consistency gtid_executed gtid_executed_compression_period gtid_mode gtid_next gtid_next_list gtid_owned gtid_purged have_compress have_dynamic_loading have_geometry have_profiling have_query_cache have_rtree_keys have_statement_timeout have_symlink histogram_generation_max_mem_size host_cache_size hostname identity immediate_server_version information_schema_stats_expiry init_connect init_file init_replica init_slave innodb_adaptive_flushing innodb_adaptive_flushing_lwm innodb_adaptive_hash_index innodb_adaptive_hash_index_parts innodb_adaptive_max_sleep_delay innodb_api_bk_commit_interval innodb_api_disable_rowlock innodb_api_enable_binlog innodb_api_enable_mdl innodb_api_trx_level innodb_autoextend_increment innodb_autoinc_lock_mode innodb_background_drop_list_empty innodb_buf_flush_list_added_size innodb_buf_flush_list_now innodb_buffer_pool_chunk_size innodb_buffer_pool_debug innodb_buffer_pool_dump_at_shutdown innodb_buffer_pool_dump_now innodb_buffer_pool_dump_pct innodb_buffer_pool_evict innodb_buffer_pool_filename innodb_buffer_pool_in_core_file innodb_buffer_pool_instances innodb_buffer_pool_load_abort innodb_buffer_pool_load_at_startup innodb_buffer_pool_load_now innodb_buffer_pool_size innodb_change_buffer_max_size innodb_change_buffering innodb_change_buffering_debug innodb_checkpoint_disabled innodb_checksum_algorithm innodb_cmp_per_index_enabled innodb_commit_concurrency innodb_compress_debug innodb_compression_failure_threshold_pct innodb_compression_level innodb_compression_pad_pct_max innodb_concurrency_tickets innodb_data_file_path innodb_data_home_dir innodb_ddl_log_crash_reset_debug innodb_deadlock_detect innodb_debug_sys_mem_size innodb_dedicated_server innodb_default_row_format innodb_dict_stats_disabled_debug innodb_directories innodb_disable_background_merge innodb_disable_sort_file_cache innodb_doublewrite innodb_doublewrite_batch_size innodb_doublewrite_dir innodb_doublewrite_files innodb_doublewrite_pages innodb_extend_and_initialize innodb_fast_shutdown innodb_fil_make_page_dirty_debug innodb_file_per_table innodb_fill_factor innodb_flush_log_at_timeout innodb_flush_log_at_trx_commit innodb_flush_method innodb_flush_neighbors innodb_flush_sync innodb_flushing_avg_loops innodb_force_load_corrupted innodb_force_recovery innodb_force_recovery_crash innodb_fsync_threshold innodb_ft_aux_table innodb_ft_cache_size innodb_ft_enable_diag_print innodb_ft_max_token_size innodb_ft_min_token_size innodb_ft_num_word_optimize innodb_ft_result_cache_limit innodb_ft_server_stopword_table innodb_ft_sort_pll_degree innodb_ft_total_cache_size innodb_idle_flush_pct innodb_io_capacity innodb_io_capacity_max innodb_limit_optimistic_insert_debug innodb_log_buffer_size innodb_log_checkpoint_every innodb_log_checkpoint_fuzzy_now innodb_log_checkpoint_now innodb_log_checksums innodb_log_compressed_pages innodb_log_flush_events innodb_log_flush_notifier_spin_delay innodb_log_flush_notifier_timeout innodb_log_flush_now innodb_log_flusher_spin_delay innodb_log_flusher_timeout innodb_log_group_home_dir innodb_log_recent_written_size innodb_log_spin_cpu_abs_lwm innodb_log_spin_cpu_pct_hwm innodb_log_wait_for_flush_spin_delay innodb_log_wait_for_flush_spin_hwm innodb_log_wait_for_flush_timeout innodb_log_wait_for_write_spin_delay innodb_log_wait_for_write_timeout innodb_log_write_ahead_size innodb_log_write_events innodb_log_write_max_size innodb_log_write_notifier_spin_delay innodb_log_write_notifier_timeout innodb_log_writer_spin_delay innodb_log_writer_threads innodb_log_writer_timeout innodb_lru_scan_depth innodb_master_thread_disabled_debug innodb_max_dirty_pages_pct innodb_max_dirty_pages_pct_lwm innodb_max_purge_lag innodb_max_purge_lag_delay innodb_max_undo_log_size innodb_merge_threshold_set_all_debug innodb_monitor_disable innodb_monitor_enable innodb_monitor_reset innodb_monitor_reset_all innodb_numa_interleave innodb_old_blocks_pct innodb_old_blocks_time innodb_online_alter_log_max_size innodb_open_files innodb_optimize_fulltext_only innodb_page_cleaner_disabled_debug innodb_page_cleaners innodb_page_hash_locks innodb_page_size innodb_print_all_deadlocks innodb_print_ddl_logs innodb_purge_batch_size innodb_purge_rseg_truncate_frequency innodb_purge_run_now innodb_purge_stop_now innodb_purge_threads innodb_random_read_ahead innodb_read_ahead_threshold innodb_read_io_threads innodb_read_only innodb_redo_log_archive_dirs innodb_redo_log_capacity innodb_redo_log_encrypt innodb_replication_delay innodb_rollback_on_timeout innodb_rollback_segments innodb_saved_page_number_debug innodb_segment_reserve_factor innodb_semaphore_wait_timeout_debug innodb_sort_buffer_size innodb_spin_wait_delay innodb_spin_wait_pause_multiplier innodb_stats_auto_recalc innodb_stats_include_delete_marked innodb_stats_method innodb_stats_on_metadata innodb_stats_persistent innodb_stats_persistent_sample_pages innodb_stats_transient_sample_pages innodb_status_file innodb_status_output innodb_status_output_locks innodb_sync_array_size innodb_sync_debug innodb_sync_spin_loops innodb_temp_data_file_path innodb_temp_tablespaces_dir innodb_thread_concurrency innodb_thread_sleep_delay innodb_trx_purge_view_update_only_debug innodb_trx_rseg_n_slots_debug innodb_undo_directory innodb_undo_log_encrypt innodb_undo_log_truncate innodb_use_fdatasync innodb_use_native_aio innodb_validate_tablespace_paths innodb_version innodb_write_io_threads insert_id interactive_timeout internal_tmp_mem_storage_engine join_buffer_size keep_files_on_create key_buffer_size key_cache_age_threshold key_cache_block_size key_cache_division_limit keyring_operations large_files_support large_page_size large_pages last_insert_id lc_messages lc_messages_dir lc_time_names license local_infile lock_wait_timeout locked_in_memory log_bin log_bin_basename log_bin_index log_bin_trust_function_creators log_diagnostic log_diagnostic_enable log_error log_error_services log_error_suppression_list log_error_verbosity log_isam log_output log_queries_not_using_indexes log_raw log_replica_updates log_short_format log_slave_updates log_slow_admin_statements log_slow_extra log_slow_replica_statements log_slow_slave_statements log_statements_unsafe_for_binlog log_tc log_tc_size log_throttle_queries_not_using_indexes log_timestamps long_query_time low_priority_updates lower_case_file_system lower_case_table_names mandatory_roles master_retry_count master_verify_checksum max_allowed_packet max_binlog_cache_size max_binlog_dump_events max_binlog_size max_binlog_stmt_cache_size max_connect_errors max_connections max_delayed_threads max_digest_length max_error_count max_execution_time max_heap_table_size max_insert_delayed_threads max_join_size max_length_for_sort_data max_points_in_geometry max_prepared_stmt_count max_relay_log_size max_seeks_for_key max_sort_length max_sp_recursion_depth max_user_connections max_write_lock_count memlock min_examined_row_limit named_pipe named_pipe_full_access_group net_buffer_length net_read_timeout net_retry_count net_write_timeout no_monitor offline_mode old_alter_table open_files_limit optimizer_max_subgraph_pairs optimizer_prune_level optimizer_search_depth optimizer_switch optimizer_trace optimizer_trace_features optimizer_trace_limit optimizer_trace_max_mem_size optimizer_trace_offset original_commit_timestamp original_server_version parser_max_mem_size partial_revokes password_history password_require_current password_reuse_interval performance_schema performance_schema_accounts_size performance_schema_consumer_events_stages_current performance_schema_consumer_events_stages_history performance_schema_consumer_events_stages_history_long performance_schema_consumer_events_statements_cpu performance_schema_consumer_events_statements_current performance_schema_consumer_events_statements_history performance_schema_consumer_events_statements_history_long performance_schema_consumer_events_transactions_current performance_schema_consumer_events_transactions_history performance_schema_consumer_events_transactions_history_long performance_schema_consumer_events_waits_current performance_schema_consumer_events_waits_history performance_schema_consumer_events_waits_history_long performance_schema_consumer_global_instrumentation performance_schema_consumer_statements_digest performance_schema_consumer_thread_instrumentation performance_schema_digests_size performance_schema_error_size performance_schema_events_stages_history_long_size performance_schema_events_stages_history_size performance_schema_events_statements_history_long_size performance_schema_events_statements_history_size performance_schema_events_transactions_history_long_size performance_schema_events_transactions_history_size performance_schema_events_waits_history_long_size performance_schema_events_waits_history_size performance_schema_hosts_size performance_schema_instrument performance_schema_logger performance_schema_max_cond_classes performance_schema_max_cond_instances performance_schema_max_digest_length performance_schema_max_digest_sample_age performance_schema_max_file_classes performance_schema_max_file_handles performance_schema_max_file_instances performance_schema_max_index_stat performance_schema_max_logger_classes performance_schema_max_memory_classes performance_schema_max_metadata_locks performance_schema_max_meter_classes performance_schema_max_metric_classes performance_schema_max_mutex_classes performance_schema_max_mutex_instances performance_schema_max_prepared_statements_instances performance_schema_max_program_instances performance_schema_max_rwlock_classes performance_schema_max_rwlock_instances performance_schema_max_socket_classes performance_schema_max_socket_instances performance_schema_max_sql_text_length performance_schema_max_stage_classes performance_schema_max_statement_classes performance_schema_max_statement_stack performance_schema_max_table_handles performance_schema_max_table_instances performance_schema_max_table_lock_stat performance_schema_max_thread_classes performance_schema_max_thread_instances performance_schema_meter performance_schema_session_connect_attrs_size performance_schema_setup_actors_size performance_schema_setup_objects_size performance_schema_show_processlist performance_schema_users_size persist_sensitive_variables_in_plaintext pid_file plugin_dir plugin_load plugin_load_add port port_open_timeout preload_buffer_size print_identified_with_as_hex profiling profiling_history_size protocol_compression_algorithms protocol_version proxy_user pseudo_replica_mode pseudo_slave_mode pseudo_thread_id query_alloc_block_size query_prealloc_size rand_seed1 rand_seed2 range_alloc_block_size range_optimizer_max_mem_size rbr_exec_mode read_buffer_size read_only read_rnd_buffer_size regexp_stack_limit regexp_time_limit relay_log relay_log_basename relay_log_index relay_log_purge relay_log_recovery relay_log_space_limit replica_allow_batching replica_allow_higher_version_source replica_checkpoint_group replica_checkpoint_period replica_compressed_protocol replica_exec_mode replica_load_tmpdir replica_max_allowed_packet replica_net_timeout replica_parallel_workers replica_pending_jobs_size_max replica_preserve_commit_order replica_skip_errors replica_sql_verify_checksum replica_transaction_retries replica_type_conversions replicate_do_db replicate_do_table replicate_ignore_db replicate_ignore_table replicate_rewrite_db replicate_same_server_id replicate_wild_do_table replicate_wild_ignore_table replication_optimize_for_static_plugin_config replication_sender_observe_commit_only report_host report_password report_port report_user require_row_format require_secure_transport resultset_metadata rpl_read_size rpl_stop_replica_timeout rpl_stop_slave_timeout safe_user_create schema_definition_cache secondary_engine_cost_threshold secure_file_priv select_into_buffer_size select_into_disk_sync select_into_disk_sync_delay server_id server_id_bits server_memory server_uuid session_track_gtids session_track_schema session_track_state_change session_track_system_variables session_track_transaction_info set_operations_buffer_size sha256_password_proxy_users shared_memory shared_memory_base_name show_create_table_skip_secondary_engine show_create_table_verbosity show_gipk_in_create_table_and_information_schema show_replica_auth_info show_slave_auth_info skip_external_locking skip_name_resolve skip_networking skip_new skip_replica_start skip_show_database skip_slave_start skip_stack_trace slave_allow_batching slave_checkpoint_group slave_checkpoint_period slave_compressed_protocol slave_exec_mode slave_load_tmpdir slave_max_allowed_packet slave_net_timeout slave_parallel_workers slave_pending_jobs_size_max slave_preserve_commit_order slave_skip_errors slave_sql_verify_checksum slave_transaction_retries slave_type_conversions slow_launch_time slow_query_log slow_query_log_file slow_start_timeout socket sort_buffer_size source_verify_checksum sporadic_binlog_dump_fail sql_auto_is_null sql_big_selects sql_buffer_result sql_generate_invisible_primary_key sql_log_bin sql_log_off sql_mode sql_notes sql_quote_show_create sql_replica_skip_counter sql_safe_updates sql_select_limit sql_slave_skip_counter sql_warnings ssl_fips_mode standalone statement_id stored_program_cache stored_program_definition_cache super_large_pages super_read_only symbolic_links sync_binlog sync_master_info sync_relay_log sync_relay_log_info sync_source_info sysdate_is_now system_time_zone table_definition_cache table_encryption_privilege_check table_open_cache table_open_cache_instances table_open_cache_triggers tablespace_definition_cache tc_heuristic_recover temptable_max_mmap temptable_max_ram terminology_use_previous thread_cache_size thread_handling thread_stack time_zone timestamp tls_certificates_enforced_validation tmp_table_size tmpdir transaction_alloc_block_size transaction_allow_batching transaction_isolation transaction_prealloc_size transaction_read_only unique_checks updatable_views_with_limit upgrade use_secondary_engine user validate_user_plugins version version_comment version_compile_machine version_compile_os version_compile_zlib version_with_update wait_timeout warning_count windowing_use_high_precision xa_detach_on_prepare'.split(' '));
