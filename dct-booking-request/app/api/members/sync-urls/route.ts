import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { getD1 } from "@/lib/db";

export const runtime = "edge";

const CONFIRMED_MEMBER_URLS: Record<string, string> = {
  "aab": "https://aab.uk/",
  "ab fiftyone": "https://abfiftyone.com/",
  "adura": "https://adura.com/",
  "afiniti consultants llp": "https://www.afiniti.co.uk/",
  "amplus energy": "https://amplus-energy.com/",
  "aon": "https://www.aon.com/industry-expertise/energy-mining.jsp",
  "arup": "https://www.arup.com/markets/energy/",
  "aurora energy services": "https://www.auroraenergy.co/en-gb",
  "bdo": "https://www.bdo.co.uk/en-gb/insights/industries/natural-resources-and-energy/oil-and-gas-market-overview",
  "big partnership": "https://www.bigpartnership.co.uk/",
  "black & veatch": "https://www.bv.com/",
  "bold st media": "https://boldstmedia.com",
  "borr drilling": "https://www.borrdrilling.com",
  "brodies": "https://brodies.com/",
  "centrii uk ltd": "https://www.cfp.energy/en/products-and-solutions/power/centrii",
  "cgi": "https://www.cgi.com/uk/en-gb",
  "chorus training": "https://chorustraining.com",
  "compex": "https://store.compex.org.uk/",
  "conrad energy": "https://conradenergy.co.uk/",
  "copper consultancy": "https://copperconsultancy.com/",
  "crowe u.k. llp": "https://www.crowe.com/uk",
  "cwp energy": "https://cwpenergy.uk/",
  "deep manufacturing": "https://www.deepmanufacturing.com/",
  "dnv": "https://www.dnv.co.uk/energy/",
  "draeger": "https://www.draeger.com/en_uk/Home",
  "ecitb": "https://www.ecitb.org.uk/",
  "eclipse power": "https://eclipsepower.co.uk/",
  "edf power solutions": "https://www.edf-powersolutions.uk/",
  "enquest": "https://www.enquest.com/",
  "expro": "https://www.expro.com/",
  "fathom group": "https://fathom-group.com/",
  "flexitricity": "https://www.flexitricity.com/",
  "forvis mazars llp": "https://www.forvismazars.com/uk/en",
  "global energy group": "https://glo-bal.com/news",
  "global shipping services": "https://global-shipping.co.uk/",
  "grace may people": "https://gracemaypeople.com/",
  "hitachi energy": "https://www.hitachienergy.com/uk-ie/en",
  "hsbc": "https://www.hsbc.co.uk/",
  "ifs": "https://www.ifs.com/en",
  "ikm testing uk": "https://www.ikm.com/ikm-testing-uk/",
  "introspexion": "https://www.introspexion.com/",
  "katoni engineering ltd": "https://www.katoni.com/",
  "kent group fzco": "https://www.kentgroup.com/",
  "kingsfield academy": "https://www.kingsfieldacademy.com/",
  "kirby": "https://www.kirbygroup.com/sectors/power-and-renewables/",
  "kpmg": "https://kpmg.com/uk/en/about.html",
  "marks & clerk": "https://www.marks-clerk.com/",
  "moblyze": "https://moblyze.me",
  "montrose port authority": "https://montroseport.co.uk/",
  "morton fraser macroberts llp": "https://www.mfmac.com/",
  "nadara": "https://nadara.com/",
  "nexos": "https://nexos.solutions/",
  "norman broadbent": "https://www.normanbroadbent.com/",
  "north sea transition authority (nsta)": "https://www.nstauthority.co.uk/about-us/",
  "north star shipping": "https://www.north-star.co.uk/services",
  "northen endurance partnership": "http://northernendurancepartnership.co.uk/",
  "ocean winds": "https://www.oceanwinds.com/",
  "opito ltd": "https://opito.com/",
  "orsted": "https://orsted.co.uk/",
  "osso": "https://www.ossoltd.com/",
  "paratus commercial services": "https://paratuscommercial.com/",
  "petrofac": "https://www.petrofac.com/",
  "pinsent masons": "https://www.pinsentmasons.com/",
  "preng & associates": "https://www.preng.com/",
  "px group limited": "https://www.pxlimited.com/",
  "rbs": "https://www.rbs.co.uk/business.html",
  "reach subsea": "https://reachsubsea.com/",
  "rsk group": "https://rskgroup.com/",
  "rx global": "https://rxglobal.com/",
  "scottish national investment bank": "https://www.thebank.scot/",
  "siemens energy": "https://www.siemens-energy.com/us/en/search-results.html",
  "spirit energy": "https://www.spirit-energy.com/",
  "ssen transmission": "https://www.ssen-transmission.co.uk/contact-us/",
  "step change in safety": "https://www.stepchangeinsafety.com/",
  "sword group": "https://www.sword-group.com/",
  "teesside university": "https://www.tees.ac.uk/",
  "tri-tech contracting": "https://tri-techcontracting.co.uk/",
  "uk atomic energy authority (ukaea)": "https://www.ukaea.org/",
  "university of aberdeen": "https://www.abdn.ac.uk/",
  "veri energy": "https://verienergy.com/",
  "verlume world": "https://verlume.world/",
  "viaro energy": "https://www.viaro.co.uk/",
  "well-safe solutions": "https://www.wellsafesolutions.com/",
  "wellvector": "https://wellvector.ai/",
};

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUserFromRequest(request);
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = getD1();
    const { results } = await db
      .prepare("SELECT id, company_name FROM members")
      .all<{ id: string; company_name: string }>();

    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const row of results || []) {
      const key = (row.company_name || "").trim().toLowerCase();
      const matchedUrl = CONFIRMED_MEMBER_URLS[key] || null;
      await db
        .prepare("UPDATE members SET website_url = ?, updated_at = ? WHERE id = ?")
        .bind(matchedUrl, now, row.id)
        .run();
      if (matchedUrl) updatedCount += 1;
    }

    return NextResponse.json(
      { ok: true, updatedCount, totalMembers: (results || []).length },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to sync member URLs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
