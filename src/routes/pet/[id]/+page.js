// Decode + sanitize the pet's URL config before render (works SSR + client).
import { error } from "@sveltejs/kit";
import { decodePetConfig } from "$lib/petCodec.js";

export function load({ params }) {
  const config = decodePetConfig(params.id);
  if (!config) throw error(404, "this pet egg didn't hatch — bad link?");
  return { config, id: params.id };
}
