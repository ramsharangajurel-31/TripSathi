import { fetchAiStatus } from "../services/aiApi";
import useServerQuery from "./useServerQuery";

/** true only when the server says an AI key is set up. While loading, or on any error, it is false. */
export default function useAiEnabled() {
  const { data } = useServerQuery("ai-status", (signal) => fetchAiStatus(signal));
  return data?.enabled === true;
}
