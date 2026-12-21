/**
 * The values of an operation that succeeded, or its error. The fields of the other case are
 * undefined, so that both can be destructured at once.
 */
export type Result<Values extends object, Error> =
  | (Readonly<Values> & { readonly error?: undefined })
  | ({ readonly [Key in keyof Values]?: undefined } & {
      readonly error: Error;
    });
