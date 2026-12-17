import { BASE_PATH } from "../constants.ts";
import { getHTMLElement } from "../elements.ts";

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
    const item = document.createElement("li");
    item.append(createAvatar(credit), createDetails(credit));
    list.append(item);
  }

  list.hidden = credits.length === 0;
}

function createAvatar(credit: Credit): HTMLElement {
  let src: string | undefined;
  if (credit.avatar !== undefined) {
    src = `${BASE_PATH}/assets/${credit.avatar}`;
  } else if (credit.github !== undefined) {
    src = `https://github.com/${credit.github}.png?size=64`;
  }

  if (src === undefined) {
    const initial = document.createElement("span");
    initial.className = "credit-avatar";
    initial.textContent = credit.name.charAt(0);
    return initial;
  }

  const avatar = document.createElement("img");
  avatar.className = "credit-avatar";
  avatar.src = src;
  avatar.alt = "";
  avatar.loading = "lazy";
  return avatar;
}

function createDetails(credit: Credit): HTMLElement {
  const details = document.createElement("span");
  details.className = "credit-details";

  if (credit.github === undefined) {
    details.append(credit.name);
  } else {
    const link = document.createElement("a");
    link.href = `https://github.com/${credit.github}`;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = credit.name;
    details.append(link);
  }

  if (credit.handle !== undefined) {
    const handle = document.createElement("span");
    handle.className = "credit-handle";
    handle.textContent = `@${credit.handle}`;
    details.append(" ", handle);
  }

  if (credit.note !== undefined) {
    const note = document.createElement("span");
    note.className = "credit-role";
    note.textContent = credit.note;
    details.append(note);
  }

  return details;
}
