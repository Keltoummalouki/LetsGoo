import { errorResponse } from "@/server/errors";
import { readPhoto } from "@/server/photos";

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    return await readPhoto((await params).name);
  } catch (error) {
    return errorResponse(error);
  }
}
