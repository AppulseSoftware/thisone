import { mountFrame } from "@appulse/thisone-widget/frame";
import { localTransport } from "./transport.js";

mountFrame({ transport: localTransport, refreshMs: 500 });
