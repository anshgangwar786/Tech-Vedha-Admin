import { describe, expect, it } from "vitest";
import { findUnsafeSvgContent } from "./svgSafety";

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const check = (s: string) => findUnsafeSvgContent(Buffer.from(s));

describe("findUnsafeSvgContent", () => {
  it.each([
    `<svg ${NS}><path d="M0 0"/></svg>`,
    `<?xml version="1.0" encoding="UTF-8" standalone="no"?><!-- Figma --><svg ${NS}/>`,
    `﻿<?xml version="1.0"?>\n<svg ${NS}/>`,
    `<svg ${NS}><style>.a{fill:red}</style><image href="data:image/png;base64,AAAA"/></svg>`,
    `<svg ${NS}><animate attributeName="opacity" values="0;1"/></svg>`,
  ])("should accept a safe SVG: %s", (s) => expect(check(s)).toBeNull());

  it.each([
    `<?xml-stylesheet type="text/xsl" href="data:text/xml,x"?><svg ${NS}/>`,
    `<?xml version="1.0"?><?xml-stylesheet href="#x"?><svg ${NS}/>`,
    `<?xml version="1.0" encoding="ISO-2022-JP"?><svg ${NS}/>`,
    `<?xml version="1.0" encoding="UTF-7"?><svg ${NS}/>`,
    `<svg ${NS}>\u001b$B</svg>`,
    `<svg ${NS}><script>1</script></svg>`,
    `<svg ${NS} onload="x()"/>`,
    `<svg ${NS}><a href="java&#115;cript:x()"/></svg>`,
    `<svg ${NS}><use href="data:image/svg+xml;base64,AAAA"/></svg>`,
    `<svg ${NS}><a href="data:text/html,x"/></svg>`,
    `<svg ${NS}><set attributeName="onclick" to="x()"/></svg>`,
    "<html></html>",
  ])("should refuse an unsafe SVG: %s", (s) => expect(check(s)).toEqual(expect.any(String)));

  it("should refuse text that is not valid UTF-8", () => {
    expect(findUnsafeSvgContent(Buffer.concat([Buffer.from(`<svg ${NS}>`), Buffer.from([0xff, 0xfe])]))).toBe("it is not UTF-8 text");
  });
});
