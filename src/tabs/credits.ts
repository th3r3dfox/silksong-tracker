import { getAssetSrc } from "../asset-paths.ts";
import { getHTMLElement } from "../elements.ts";
import { createElement } from "../utils.ts";

interface Credit {
  readonly name: string;
  readonly github?: string;
  readonly handle?: string;
  readonly avatar?: string;
  readonly note?: string;
}

const CONTRIBUTORS = [
  {
    github: "th3r3dfox",
    name: "th3r3dfox",
  },
  {
    github: "Zamiell",
    name: "Zamiell",
  },
  {
    github: "theezeb",
    name: "theezeb",
  },
  {
    github: "BrickOyster",
    name: "BrickOyster",
  },
  {
    github: "ArEyeses79",
    name: "ArEyeses79",
  },
  {
    github: "Ben-Miller0",
    name: "Ben-Miller0",
  },
  {
    github: "Count-MHM",
    name: "Count-MHM",
  },
  {
    github: "Wyverald",
    name: "Wyverald",
  },
  {
    github: "weytools",
    name: "weytools",
  },
  {
    github: "dctabansi",
    name: "dctabansi",
  },
  {
    github: "niclake",
    name: "niclake",
  },
  {
    github: "EndergamerHUN",
    name: "EndergamerHUN",
  },
  {
    github: "saiki-k",
    name: "saiki-k",
  },
  {
    github: "DouglasAR01",
    name: "DouglasAR01",
  },
] as const;

/** People from the community who helped with testing, data or feedback. */
const COMMUNITY = [
  {
    name: "Gat",
    handle: "coffee_cat0919",
    avatar: "misc/credits/gat.png",
    note: "Shared the map with the technical room names",
  },
] as const satisfies readonly Credit[];

const contributorsList = getHTMLElement("credits-contributors");
const communityList = getHTMLElement("credits-community");

let rendered = false;

export function updateTabCredits(): void {
  if (rendered) {
    return;
  }
  rendered = true;

  fillList(contributorsList, CONTRIBUTORS);
  fillList(communityList, COMMUNITY);
}

function fillList(list: HTMLElement, credits: readonly Credit[]) {
  list.replaceChildren();

  for (const credit of credits) {
    list.append(
      createElement("li", "", createAvatar(credit), createDetails(credit)),
    );
  }

  list.hidden = credits.length === 0;
}

function createAvatar(credit: Credit): HTMLElement {
  let src: string | undefined;
  if (credit.avatar !== undefined) {
    src = getAssetSrc(credit.avatar);
  } else if (credit.github !== undefined) {
    src = `https://github.com/${credit.github}.png?size=64`;
  }

  if (src === undefined) {
    return createElement("span", "credit-avatar", credit.name.charAt(0));
  }

  const avatar = createElement("img", "credit-avatar");
  avatar.src = src;
  avatar.alt = "";
  avatar.loading = "lazy";
  return avatar;
}

function createDetails(credit: Credit): HTMLElement {
  const details = createElement("span", "credit-details");

  if (credit.github === undefined) {
    details.append(credit.name);
  } else {
    const link = createElement("a", "", credit.name);
    link.href = `https://github.com/${credit.github}`;
    link.target = "_blank";
    link.rel = "noopener";
    details.append(link);
  }

  if (credit.handle !== undefined) {
    details.append(
      " ",
      createElement("span", "credit-handle", `@${credit.handle}`),
    );
  }

  if (credit.note !== undefined) {
    details.append(createElement("span", "credit-role", credit.note));
  }

  return details;
}
