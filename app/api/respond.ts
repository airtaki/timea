/** Runs a route handler; whatever it throws becomes a JSON error. */
export async function respond(handler: () => Promise<unknown>) {
  try {
    return Response.json(await handler());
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

/** A mistake in the request. Its message is shown to the user. */
export class RequestError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string,
  ) {
    super(message);
  }
}
