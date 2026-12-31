/** Runs a route handler; whatever it throws becomes a JSON error. */
export async function respond(handler: () => Promise<object>) {
  try {
    const result = await handler();
    return result instanceof Response ? result : Response.json(result);
  } catch (error) {
    if (error instanceof RequestError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json(
      { error: "Váratlan hiba történt a szerveren." },
      { status: 500 },
    );
  }
}

/** Its message is shown to the user. */
export class RequestError extends Error {
  constructor(
    readonly status: 400 | 404 | 502 | 503,
    message: string,
  ) {
    super(message);
  }
}
