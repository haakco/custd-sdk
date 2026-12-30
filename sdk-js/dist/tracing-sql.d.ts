/** The part of a query that is read. It is a copy, because a slice would hold the whole query in memory. */
export declare function boundedSql(sql: string): string;
/** Empty for a system whose quoting is not known, because a guess could leave a value in the text. */
export declare function sqlWithoutValues(system: string, sql: string): string;
