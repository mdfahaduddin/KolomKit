import type { Extension } from "../core/extension";
import { base } from "./base";
import { blocks } from "./blocks";
import { boxes } from "./boxes";
import { characters } from "./characters";
import { checklist } from "./checklist";
import { history } from "./history";
import { image } from "./image";
import { indent } from "./indent";
import { link } from "./link";
import { lists } from "./lists";
import { marks } from "./marks";
import { mention } from "./mention";
import { fullscreen } from "./fullscreen";
import { move } from "./move";
import { paste } from "./paste";
import { search } from "./search";
import { source } from "./source";
import { tables } from "./tables";
import { textStyle } from "./text-style";
import { typing } from "./typing";
import { video } from "./video";

/**
 * Order matters: earlier extensions handle a key first, so lists come before blocks for Enter,
 * and earlier marks are written outside later ones, so links wrap formatting.
 */
export function defaultExtensions(): Extension[] {
  return [
    base(), history(), lists(), checklist(), boxes(), blocks(), move(), indent(), link(), marks(), textStyle(), image(), video(),
    tables(), paste(), search(), source(), fullscreen(), characters(), typing(), mention(),
  ];
}
