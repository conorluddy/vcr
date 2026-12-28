// JASSUB's own worker. The stall module comes first so that its listener runs before JASSUB's.
import "./stall.js";
import "jassub/dist/worker/worker.js";
