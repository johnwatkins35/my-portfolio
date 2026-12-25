(function () {
  const STEPS = [
    "welcome", "upload", "details", "military", "referral", "process", "contact",
    "summary", "education", "skills", "certs", "experience", "resume", "preferences", "complete"
  ];
  const STEP_LABEL = {
    welcome: "Welcome", upload: "Upload", details: "Details", military: "Military",
    referral: "Referral", process: "Process", contact: "Contact", summary: "Summary",
    education: "Education", skills: "Skills", certs: "Certs", experience: "Experience",
    resume: "Resume", preferences: "Preferences", complete: "Complete"
  };
  const KEY = "dutyline.v1";
  const ui = {
    error: "",
    notice: "",
    authMode: "signup",
    dash: "overview",
    resumeKind: "civilian",
    scrollKey: "",
    showPass: false,
    tailor: { title: "", company: "", text: "", result: null },
    lookup: { branch: "Army", code: "", hit: null }
  };

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function load() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY));
      if (parsed && Array.isArray(parsed.users)) return parsed;
    } catch (e) {}
    return { users: [], sessionUserId: null };
  }

  function save(db) {
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  function session() {
    const db = load();
    return db.users.find(function (user) { return user.id === db.sessionUserId; }) || null;
  }

  function ensureLocalUser() {
    const db = load();
    const current = db.users.find(function (user) { return user.id === db.sessionUserId; });
    if (current) return current;
    if (db.users.length) {
      db.sessionUserId = db.users[0].id;
      save(db);
      return db.users[0];
    }
    const user = {
      id: crypto.randomUUID(),
      name: "",
      email: "",
      passHash: "",
      profile: blankProfile(null)
    };
    db.users.push(user);
    db.sessionUserId = user.id;
    save(db);
    return user;
  }

  function withUser(fn) {
    const db = load();
    const user = db.users.find(function (item) { return item.id === db.sessionUserId; });
    if (!user) return null;
    fn(user, db);
    save(db);
    return user;
  }

  async function hashPass(password) {
    const data = new TextEncoder().encode("dutyline:" + password);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }

  function blankProfile(user) {
    return {
      method: "",
      uploadText: "",
      uploadName: "",
      careerFields: [],
      clearance: "None",
      veteransPreference: "No Veterans Preference",
      military: {
        affiliation: "Veteran",
        branch: "Army",
        payGrade: "E-5",
        code: "",
        codeTitle: "",
        civilianTitle: "",
        start: "",
        end: "",
        current: false
      },
      referral: "",
      process: { target: "Both", timeline: "Already out", years: "" },
      contact: {
        fullName: user && user.name ? user.name : "",
        email: user && user.email ? user.email : "",
        phone: "",
        city: "",
        state: "",
        linkedin: ""
      },
      summary: "",
      education: [],
      skills: [],
      certs: [],
      experience: [],
      preferences: { workplace: "Open to any", relocate: "Open", locations: "", showClearance: true, citizenship: "" },
      pitch: { short: "", long: "", linkedin: "" },
      letter: { company: "", role: "", manager: "", federal: false, body: "" },
      jobs: [],
      step: "welcome",
      editing: false,
      finished: false
    };
  }

  function setPath(obj, path, value) {
    const parts = path.split(".");
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null) return;
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function gradesFor(branch) {
    if (branch === "Air Force" || branch === "Space Force") {
      return DUTY.grades.filter(function (grade) { return grade.charAt(0) !== "W"; });
    }
    return DUTY.grades.slice();
  }

  function lookupCode(branch, code) {
    const wanted = String(code || "").trim().toUpperCase();
    if (!wanted) return null;
    return DUTY.mos.find(function (item) {
      return item.branch === branch && item.code.toUpperCase() === wanted;
    }) || null;
  }

  function rankName(profile) {
    const table = DUTY.ranks[profile.military.branch] || {};
    return table[profile.military.payGrade] || "";
  }

  function titleFor(hit, grade) {
    if (!hit) return "";
    const lead = /^E-[5-9]|^O-|^W-[3-5]/.test(grade);
    return lead && hit.lead ? hit.lead : hit.civilian[0];
  }

  function needsService(profile) {
    return profile.military.affiliation !== "Military spouse" && profile.military.affiliation !== "Dependent";
  }

  function suggestions(profile) {
    const hit = lookupCode(profile.military.branch, profile.military.code);
    const fromFields = profile.careerFields.flatMap(function (field) {
      return DUTY.fieldSkills[field] || [];
    });
    const list = (hit ? hit.skills : []).concat(fromFields);
    const seen = {};
    const out = [];
    list.forEach(function (skill) {
      const key = skill.toLowerCase();
      if (!seen[key]) {
        seen[key] = true;
        out.push(skill);
      }
    });
    return out;
  }

  function fmtMonth(value) {
    if (!value) return "";
    const parts = String(value).split("-");
    const month = MONTHS[(Number(parts[1]) || 1) - 1] || "";
    return (month + " " + (parts[0] || "")).trim();
  }

  function dateRange(job) {
    const start = fmtMonth(job.start);
    const end = job.current ? "Present" : fmtMonth(job.end);
    if (start && end) return start + " – " + end;
    return start || end || "";
  }

  function translateLine(line) {
    let out = line;
    const keys = Object.keys(DUTY.jargon).sort(function (a, b) { return b.length - a.length; });
    keys.forEach(function (key) {
      const re = new RegExp("\\b" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi");
      out = out.replace(re, DUTY.jargon[key]);
    });
    return out.replace(/\s{2,}/g, " ").trim();
  }

  function jargonHits(text) {
    const hits = [];
    Object.keys(DUTY.jargon).forEach(function (key) {
      const re = new RegExp("\\b" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "gi");
      const count = (text.match(re) || []).length;
      if (count) hits.push({ key: key, count: count });
    });
    return hits;
  }

  function buildSummary(profile) {
    const mil = profile.military;
    const title = mil.civilianTitle || "Professional";
    const titled = title.charAt(0).toUpperCase() + title.slice(1);
    const fields = profile.careerFields.length ? profile.careerFields.join(" and ") : "a civilian role";
    const codeBit = mil.code ? " (" + mil.code + (mil.codeTitle ? ", " + mil.codeTitle : "") + ")" : "";
    const years = profile.process.years ? profile.process.years + " years in the " + mil.branch : mil.branch + " service";
    const spouse = mil.affiliation === "Military spouse" || mil.affiliation === "Dependent";
    const who = spouse
      ? titled + ", targeting " + fields
      : titled + " with " + years + codeBit;
    const sector = profile.process.target === "Federal"
      ? "federal service"
      : profile.process.target === "Private sector"
        ? "the private sector"
        : "the private sector or federal service";
    let text = who + ". Seeking " + fields + " work in " + sector + ". Brings team tasks, training, and documented results from military duty into language a hiring manager can scan.";
    if (profile.clearance && profile.clearance !== "None") text += " Clearance: " + profile.clearance + ".";
    if (profile.veteransPreference && profile.veteransPreference !== "No Veterans Preference") {
      text += " Federal preference on file: " + profile.veteransPreference + ".";
    }
    return text;
  }

  function article(word) {
    return /^[aeiou]/i.test(word || "") ? "an" : "a";
  }

  function buildPitch(profile) {
    const title = profile.military.civilianTitle || "military professional";
    const field = profile.careerFields[0] || "a civilian role";
    const skills = profile.skills.slice(0, 3).join(", ");
    const who = profile.contact.fullName
      ? "I'm " + profile.contact.fullName + ", " + article(title) + " " + title
      : "I'm " + article(title) + " " + title;
    const shortText = who + " from the " + profile.military.branch + ", looking at " + field + ".";
    const longText = shortText + (skills ? " Strengths already on the resume: " + skills + "." : "") + " The work was mission support, written so a civilian reader can see the result.";
    return { short: shortText, long: longText, linkedin: buildSummary(profile) };
  }

  function ensureLetter(profile) {
    if (!profile.letter) profile.letter = { company: "", role: "", manager: "", federal: false, body: "" };
    if (!profile.preferences) profile.preferences = {};
    if (profile.preferences.citizenship == null) profile.preferences.citizenship = "";
    return profile.letter;
  }

  function buildLetter(profile) {
    const letter = ensureLetter(profile);
    const name = profile.contact.fullName || "Your name";
    const title = profile.military.civilianTitle || "military professional";
    const role = (letter.role || ui.tailor.title || "the open role").trim();
    const company = (letter.company || ui.tailor.company || "the hiring office").trim();
    const manager = (letter.manager || "Hiring Manager").trim();
    const bullets = profile.experience.flatMap(function (job) {
      return (job.bullets || []).map(function (line) { return line.trim(); }).filter(Boolean);
    }).slice(0, 2);
    const skills = profile.skills.slice(0, 4).join(", ");
    const when = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    const lines = [when, "", manager, company, "", "Dear " + manager + ",", ""];
    let open = "I am applying for the " + role + " role at " + company + ". I am " + article(title) + " " + title;
    if (profile.process.years) open += " with " + profile.process.years + " years in the " + profile.military.branch;
    else if (profile.military.branch) open += " with service in the " + profile.military.branch;
    open += ".";
    lines.push(open, "");
    if (bullets.length) {
      lines.push("Two examples from the resume I can discuss:");
      bullets.forEach(function (bullet) { lines.push(bullet); });
    } else {
      lines.push("Add duty bullets under Experience, then replace this draft so the letter cites work you actually did.");
    }
    lines.push("");
    if (skills) lines.push("Skills already listed on the resume: " + skills + ".");
    if (letter.federal) {
      const series = profile.careerFields.map(function (field) { return DUTY.series[field]; }).filter(Boolean);
      let federal = "This is for a federal announcement.";
      if (profile.veteransPreference && profile.veteransPreference !== "No Veterans Preference") {
        federal += " Veterans preference on the resume: " + profile.veteransPreference + ".";
      }
      if (profile.clearance && profile.clearance !== "None" && profile.preferences.showClearance) {
        federal += " Clearance listed: " + profile.clearance + ".";
      }
      if (series.length) federal += " Series to confirm on the announcement: " + series[0] + ".";
      if (profile.preferences.citizenship) federal += " Citizenship on the resume: " + profile.preferences.citizenship + ".";
      lines.push(federal);
    }
    lines.push("", "Thank you for your time.", "", name);
    if (profile.contact.phone) lines.push(profile.contact.phone);
    if (profile.contact.email) lines.push(profile.contact.email);
    return lines.join("\n");
  }

  function federalGaps(profile) {
    const gaps = [];
    const series = profile.careerFields.map(function (field) { return DUTY.series[field]; }).filter(Boolean);
    if (!series.length) gaps.push("No series comparison yet. Pick a career field in setup.");
    if (!profile.preferences.citizenship) gaps.push("Citizenship is left off. Add it under Preferences if the announcement asks.");
    if (!profile.experience.length) gaps.push("No roles yet. The federal draft needs at least one tour or job.");
    profile.experience.forEach(function (job, index) {
      const label = "Role " + (index + 1);
      if (!job.supervisor) gaps.push(label + " has no supervisor name.");
      if (!job.start) gaps.push(label + " has no start date.");
    });
    return gaps;
  }

  function federalHelp(profile) {
    const gaps = federalGaps(profile);
    const items = gaps.map(function (gap) { return "<li>" + esc(gap) + "</li>"; }).join("");
    return '<div class="callout noprint"><strong>Federal draft</strong><p class="help">Same record as the civilian resume, plus hours per week, pay grade, supervisor, veterans preference, and a series to check on the announcement. Many announcements are read at about two pages. Confirm that limit on the posting.</p>' +
      (items ? "<ul>" + items + "</ul>" : '<p class="notice">The federal lines that are filled in are on the page below.</p>') +
      "</div>";
  }

  function emptyJob(profile) {
    const mil = profile.military;
    return {
      id: crypto.randomUUID(),
      dutyTitle: [rankName(profile), mil.codeTitle].filter(Boolean).join(", "),
      civilianTitle: mil.civilianTitle || "",
      org: mil.branch ? "U.S. " + mil.branch : "",
      location: [profile.contact.city, profile.contact.state].filter(Boolean).join(", "),
      start: mil.start || "",
      end: mil.end || "",
      current: !!mil.current,
      hours: "40+",
      supervisor: "",
      superPhone: "",
      bullets: [""]
    };
  }

  function stockBullets(profile) {
    const hit = lookupCode(profile.military.branch, profile.military.code);
    const skill = (hit && hit.skills[0]) || profile.careerFields[0] || "daily operations";
    const skill2 = (hit && hit.skills[1]) || "the standard procedure";
    const lead = /^E-[5-9]|^O-|^W-[3-5]/.test(profile.military.payGrade);
    return [
      lead
        ? "Supervised a team responsible for " + skill + " and reported status up the chain of command."
        : "Carried out " + skill + " tasks and kept the section on the published schedule.",
      "Trained incoming members on " + skill2 + " so the work continued when people rotated.",
      "Kept records and equipment accountable for the section."
    ];
  }

  function enterStep(profile, step) {
    if (step === "summary" && !profile.summary.trim()) profile.summary = buildSummary(profile);
    if (step === "skills" && !profile.skills.length) profile.skills = suggestions(profile).slice(0, 8);
    if (step === "experience" && !profile.experience.length) profile.experience.push(emptyJob(profile));
    if (step === "complete") {
      if (!profile.pitch.short) profile.pitch = buildPitch(profile);
    }
  }

  function absorbUpload(profile) {
    if (!profile.uploadText.trim() || profile.experience.length) return;
    const lines = profile.uploadText.split(/\n/).map(function (line) { return line.trim(); }).filter(function (line) {
      return line.length > 40 || /^[-•*]/.test(line);
    }).map(function (line) {
      return line.replace(/^[-•*]\s*/, "");
    }).slice(0, 12);
    if (!lines.length) return;
    const job = emptyJob(profile);
    job.bullets = lines;
    profile.experience.push(job);
  }

  function validate(profile) {
    if (profile.step === "details" && !profile.careerFields.length) {
      return "Pick at least one career field, or type one and add it.";
    }
    if (profile.step === "military") {
      if (needsService(profile) && !profile.military.code.trim() && !profile.military.codeTitle.trim()) {
        return "Add a specialty code or a duty title.";
      }
      if (needsService(profile) && !profile.military.start) return "Add a start date.";
      if (!profile.military.civilianTitle.trim()) return "Add a civilian job title you could defend in an interview.";
    }
    if (profile.step === "contact") {
      if (!profile.contact.fullName.trim()) return "Add your name.";
      if (!/^\S+@\S+\.\S+$/.test(profile.contact.email.trim())) return "Add an email address.";
    }
    return "";
  }

  function resumeModel(profile, kind) {
    const contactBits = [
      profile.contact.city && profile.contact.state ? profile.contact.city + ", " + profile.contact.state : (profile.contact.city || profile.contact.state),
      profile.contact.phone,
      profile.contact.email,
      profile.contact.linkedin
    ].filter(Boolean);
    const jobs = profile.experience.map(function (job) {
      let title = job.civilianTitle || job.dutyTitle || "Role";
      if (kind === "federal" && job.dutyTitle && job.civilianTitle && job.dutyTitle !== job.civilianTitle) {
        title = job.civilianTitle + " — " + job.dutyTitle;
      }
      const meta = [];
      if (kind === "federal") {
        meta.push("Pay grade " + (profile.military.payGrade || "on request"));
        meta.push((job.hours || "40+") + " hours/week");
        meta.push("Supervisor: " + (job.supervisor || "Available on request") + (job.superPhone ? ", " + job.superPhone : ""));
      }
      return {
        title: title,
        org: job.org || "",
        location: job.location || "",
        dates: dateRange(job),
        meta: meta.join(" | "),
        bullets: (job.bullets || []).map(function (line) { return line.trim(); }).filter(Boolean)
      };
    });
    const series = profile.careerFields.map(function (field) { return DUTY.series[field]; }).filter(Boolean);
    return {
      name: profile.contact.fullName || "Your name",
      contact: contactBits.join(" · "),
      summary: profile.summary,
      clearance: profile.preferences.showClearance && profile.clearance !== "None" ? profile.clearance : "",
      citizenship: kind === "federal" ? (profile.preferences.citizenship || "") : "",
      preference: kind === "federal" ? profile.veteransPreference : "",
      target: kind === "federal" && series.length ? series[0] : "",
      skills: profile.skills,
      jobs: jobs,
      education: profile.education.filter(function (item) { return item.school || item.degree; }),
      certs: profile.certs.filter(function (item) { return item.name; }),
      kind: kind
    };
  }

  function resumeHtml(model) {
    const jobs = model.jobs.map(function (job) {
      return '<article class="job-block"><div class="job-head"><h3>' + esc(job.title) + (job.org ? ", " + esc(job.org) : "") + "</h3><span>" + esc(job.dates) + "</span></div>" +
        (job.location ? "<p class=\"meta\" style=\"text-align:left\">" + esc(job.location) + "</p>" : "") +
        (job.meta ? "<p class=\"meta\" style=\"text-align:left\">" + esc(job.meta) + "</p>" : "") +
        (job.bullets.length ? "<ul>" + job.bullets.map(function (line) { return "<li>" + esc(line) + "</li>"; }).join("") + "</ul>" : "") +
        "</article>";
    }).join("");
    const edu = model.education.map(function (item) {
      return "<p>" + esc([item.degree, item.field].filter(Boolean).join(", ")) + (item.school ? " — " + esc(item.school) : "") + (item.year ? ", " + esc(item.year) : "") + "</p>";
    }).join("");
    const certs = model.certs.map(function (item) {
      return "<li>" + esc(item.name) + (item.issuer ? ", " + esc(item.issuer) : "") + (item.year ? " (" + esc(item.year) + ")" : "") + "</li>";
    }).join("");
    return '<article class="resume-paper" id="print-sheet">' +
      '<h1 class="name">' + esc(model.name) + "</h1>" +
      (model.contact ? '<p class="contact">' + esc(model.contact) + "</p>" : "") +
      (model.citizenship ? "<p class=\"contact\">Citizenship: " + esc(model.citizenship) + "</p>" : "") +
      (model.clearance ? "<p class=\"contact\">Clearance: " + esc(model.clearance) + "</p>" : "") +
      (model.preference && model.preference !== "No Veterans Preference" ? "<p class=\"contact\">Veterans preference: " + esc(model.preference) + "</p>" : "") +
      (model.target ? "<p class=\"contact\">Target series to confirm on the announcement: " + esc(model.target) + "</p>" : "") +
      (model.summary ? "<h2>Summary</h2><p>" + esc(model.summary) + "</p>" : "") +
      (model.skills.length ? "<h2>Skills</h2><p>" + esc(model.skills.join(" · ")) + "</p>" : "") +
      (jobs ? "<h2>Experience</h2>" + jobs : "") +
      (edu ? "<h2>Education</h2>" + edu : "") +
      (certs ? "<h2>Certificates</h2><ul>" + certs + "</ul>" : "") +
      "</article>";
  }

  function resumePlain(model) {
    const lines = [model.name, model.contact, ""];
    if (model.citizenship) lines.push("Citizenship: " + model.citizenship);
    if (model.clearance) lines.push("Clearance: " + model.clearance);
    if (model.preference && model.preference !== "No Veterans Preference") lines.push("Veterans preference: " + model.preference);
    if (model.target) lines.push("Target series to confirm on the announcement: " + model.target);
    if (model.summary) lines.push("", "SUMMARY", model.summary);
    if (model.skills.length) lines.push("", "SKILLS", model.skills.join(", "));
    if (model.jobs.length) {
      lines.push("", "EXPERIENCE");
      model.jobs.forEach(function (job) {
        lines.push(job.title + (job.org ? ", " + job.org : "") + (job.dates ? " (" + job.dates + ")" : ""));
        if (job.meta) lines.push(job.meta);
        job.bullets.forEach(function (bullet) { lines.push("• " + bullet); });
      });
    }
    if (model.education.length) {
      lines.push("", "EDUCATION");
      model.education.forEach(function (item) {
        lines.push([item.degree, item.field, item.school, item.year].filter(Boolean).join(", "));
      });
    }
    if (model.certs.length) {
      lines.push("", "CERTIFICATES");
      model.certs.forEach(function (item) { lines.push(item.name); });
    }
    return lines.join("\n");
  }

  function allBulletText(profile) {
    return profile.experience.flatMap(function (job) { return job.bullets || []; }).join("\n");
  }

  function scoreProfile(profile) {
    let score = 100;
    const notes = [];
    const bullets = profile.experience.flatMap(function (job) { return (job.bullets || []).map(function (line) { return line.trim(); }).filter(Boolean); });
    const plain = resumePlain(resumeModel(profile, "civilian"));
    const words = (plain.match(/[A-Za-z0-9+]+/g) || []).length;
    const hits = jargonHits(allBulletText(profile) + "\n" + profile.experience.map(function (job) { return job.dutyTitle; }).join(" "));
    const jargonPoints = Math.min(25, hits.reduce(function (sum, hit) { return sum + hit.count; }, 0) * 4);
    const bare = bullets.filter(function (line) { return !/\d/.test(line); }).length;
    const numberPoints = Math.min(20, bare * 4);
    const missingTitle = profile.experience.some(function (job) { return !job.civilianTitle; }) || !profile.military.civilianTitle;
    if (missingTitle) {
      score -= 15;
      notes.push({ title: "Military titles a civilian would not search", detail: "Put a civilian title on each role. Rank can stay off that line.", points: 15 });
    }
    if (numberPoints) {
      score -= numberPoints;
      notes.push({ title: "Duty lines that never answer so what", detail: bare + " bullet" + (bare === 1 ? "" : "s") + " have no number. Add people, systems, hours, or how the result changed.", points: numberPoints });
    }
    if (jargonPoints) {
      score -= jargonPoints;
      notes.push({ title: "Service jargon a hiring manager has to guess", detail: hits.map(function (hit) { return hit.key; }).slice(0, 8).join(", "), points: jargonPoints });
    }
    let missing = 0;
    const missingBits = [];
    if (!profile.summary.trim()) { missing += 8; missingBits.push("summary"); }
    if (!profile.contact.email || !profile.contact.phone) { missing += 5; missingBits.push("phone or email"); }
    if (profile.experience.some(function (job) { return !job.start; })) { missing += 5; missingBits.push("dates"); }
    if (!profile.skills.length) { missing += 5; missingBits.push("skills"); }
    if (words < 120) { missing += 5; missingBits.push("length"); }
    if (missing) {
      score -= missing;
      notes.push({ title: "Missing summary, dates, or the usual pieces", detail: "Add " + missingBits.join(", ") + ".", points: missing });
    }
    score = Math.max(0, Math.min(100, score));
    return { score: score, notes: notes, words: words, hits: hits };
  }

  function keywordsFrom(text) {
    const counts = {};
    const words = String(text || "").toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) || [];
    const stop = {};
    DUTY.stopwords.forEach(function (word) { stop[word] = true; });
    words.forEach(function (word) {
      if (stop[word]) return;
      counts[word] = (counts[word] || 0) + 1;
    });
    const ranked = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 20);
    DUTY.phrases.forEach(function (phrase) {
      if (text.toLowerCase().indexOf(phrase) !== -1 && ranked.indexOf(phrase) === -1) ranked.unshift(phrase);
    });
    return ranked.slice(0, 18);
  }

  function analyzeJob(profile, title, text) {
    const resumeText = resumePlain(resumeModel(profile, "civilian")).toLowerCase();
    const keys = keywordsFrom(text);
    const found = [];
    const missing = [];
    keys.forEach(function (key) {
      if (resumeText.indexOf(key) !== -1) found.push(key);
      else missing.push(key);
    });
    const pct = keys.length ? Math.round((found.length / keys.length) * 100) : 0;
    const summary = (profile.military.civilianTitle || "Professional") +
      " targeting a " + (title || "posted") + " role. Relevant language already in this resume: " +
      (found.slice(0, 6).join(", ") || "the duties already written above") +
      ". Missing words are listed so you can add them only where the duty was real.";
    return { pct: pct, found: found, missing: missing, summary: summary };
  }

  function fillSample(profile) {
    profile.method = "fresh";
    profile.careerFields = ["Information Technology (IT)", "Cybersecurity"];
    profile.clearance = "Secret";
    profile.veteransPreference = "5-Point Preference";
    profile.military = {
      affiliation: "Veteran",
      branch: "Army",
      payGrade: "E-6",
      code: "25B",
      codeTitle: "Information Technology Specialist",
      civilianTitle: "IT support supervisor",
      start: "2019-03",
      end: "2024-08",
      current: false
    };
    profile.referral = "Just trying it on my PC";
    profile.process = { target: "Both", timeline: "Already out", years: "8" };
    profile.contact = {
      fullName: "Alex Rivera",
      email: "alex.rivera.example@email.com",
      phone: "(555) 010-0148",
      city: "Huntsville",
      state: "AL",
      linkedin: ""
    };
    profile.education = [{
      id: crypto.randomUUID(),
      school: "Northwind College",
      degree: "AAS",
      field: "Information Technology",
      year: "2022"
    }];
    profile.skills = ["Windows", "Active Directory", "Microsoft 365", "help desk", "ticketing", "access control"];
    profile.certs = [
      { id: crypto.randomUUID(), name: "CompTIA Security+", issuer: "CompTIA", year: "2023" },
      { id: crypto.randomUUID(), name: "CompTIA A+", issuer: "CompTIA", year: "2021" }
    ];
    profile.experience = [
      {
        id: crypto.randomUUID(),
        dutyTitle: "Specialist, Information Technology Specialist",
        civilianTitle: "IT support specialist",
        org: "U.S. Army",
        location: "Fort Eisenhower, GA",
        start: "2016-06",
        end: "2019-02",
        current: false,
        hours: "40+",
        supervisor: "Available on request",
        superPhone: "",
        bullets: [
          "Supported 90 user accounts and closed about 25 trouble tickets a week.",
          "Imaged 40 workstations before a unit relocation and checked each one back in."
        ]
      },
      {
        id: crypto.randomUUID(),
        dutyTitle: "Staff Sergeant, Information Technology Specialist",
        civilianTitle: "IT support supervisor",
        org: "U.S. Army",
        location: "Fort Liberty, NC",
        start: "2019-03",
        end: "2024-08",
        current: false,
        hours: "40+",
        supervisor: "Available on request",
        superPhone: "",
        bullets: [
          "NCOIC of a 6-person S6 section supporting 140 users across a battalion TOC.",
          "Ran PMCS on 40 workstations and cut repeat trouble tickets from 30 a month to 12.",
          "Trained 25 incoming soldiers on account requests, COMSEC handling, and the SOP."
        ]
      }
    ];
    profile.preferences = { workplace: "Hybrid", relocate: "Open", locations: "Huntsville, AL", showClearance: true };
    profile.summary = buildSummary(profile);
    profile.pitch = buildPitch(profile);
    profile.jobs = [{
      id: crypto.randomUUID(),
      company: "Example Defense Services",
      role: "IT support supervisor",
      status: "Saved",
      date: "2026-11-01",
      notes: "Practice row. Replace it with a real application."
    }];
    profile.step = "complete";
    profile.editing = false;
    profile.finished = true;
  }

  function options(list, selected) {
    return list.map(function (item) {
      return '<option value="' + esc(item) + '"' + (item === selected ? " selected" : "") + ">" + esc(item) + "</option>";
    }).join("");
  }

  function field(label, html, help) {
    return '<label class="field"><span>' + label + "</span>" + html + (help ? '<span class="help">' + help + "</span>" : "") + "</label>";
  }

  function textInput(path, value, type, placeholder) {
    return '<input type="' + (type || "text") + '" data-field="' + esc(path) + '" value="' + esc(value || "") + '"' +
      (placeholder ? ' placeholder="' + esc(placeholder) + '"' : "") + ">";
  }

  function header() {
    return '<header class="top noprint"><div class="top-inner"><a class="brand" href="#/">DutyLine</a><nav>' +
      '<button type="button" data-action="go" data-hash="#/">Home</button>' +
      '<button type="button" data-action="go" data-hash="#/example">Example</button>' +
      '<button type="button" data-action="go" data-hash="#/app">My resume</button>' +
      '<button type="button" data-action="theme">' + (document.documentElement.classList.contains("dark") ? "Light" : "Dark") + "</button>" +
      "</nav></div></header>";
  }

  function banner() {
    return (ui.error ? '<p class="error" role="alert">' + esc(ui.error) + "</p>" : "") +
      (ui.notice ? '<p class="notice" role="status">' + esc(ui.notice) + "</p>" : "");
  }

  function homeView() {
    return header() + '<main class="wrap"><section class="hero"><p class="kicker">On this PC</p>' +
      "<h1>A military resume workshop that stays in this browser.</h1>" +
      '<p class="lede">Set up once. DutyLine turns a specialty code, a rank, and your duty bullets into a civilian resume and a federal-style resume. Score it, compare it with a job post, and track applications. Nothing is uploaded.</p>' +
      '<div class="actions"><button class="btn" type="button" data-action="go" data-hash="#/app">Build my resume</button>' +
      '<button class="btn secondary" type="button" data-action="go" data-hash="#/example">See an example</button></div></section>' +
      '<section class="home-grid"><article class="mini"><h3>1. Set up once</h3><p>Start fresh, or paste a resume or evaluation text. Confirm the details instead of retyping every line.</p></article>' +
      '<article class="mini"><h3>2. Say it in civilian words</h3><p>A code such as 25B, IT, or 1D7X1 suggests a job title. You replace jargon only when you choose to.</p></article>' +
      '<article class="mini"><h3>3. Review and print</h3><p>Keep what is true. Print to PDF from the browser. The federal draft aims at the facts a USAJOBS reader looks for.</p></article></section>' +
      '<section class="card" style="margin-top:22px"><h2>On this PC</h2><div class="tool-grid">' +
      "<article><h3>Resume score</h3><p class=\"help\">Jargon, missing numbers, civilian titles, and the pieces a reader expects.</p></article>" +
      "<article><h3>Job match</h3><p class=\"help\">Paste a posting. See words you already used, and words you should add only if the duty was real.</p></article>" +
      "<article><h3>Cover letter</h3><p class=\"help\">A one-page draft from the resume and the job you name. It cites bullets you already wrote.</p></article>" +
      "<article><h3>Pitch and LinkedIn</h3><p class=\"help\">A short introduction and an About draft you can edit.</p></article>" +
      "<article><h3>Job tracker</h3><p class=\"help\">Saved, applied, interview, offer, or closed. Stored next to the resume.</p></article>" +
      "</div></section>" +
      '<section class="card faq" style="margin-top:16px"><h2>Questions</h2>' +
      "<details><summary>Does this send my resume anywhere?</summary><p>No. The resume lives in this browser. Download a JSON backup if you want a file on disk.</p></details>" +
      "<details><summary>Can it read a PDF?</summary><p>Paste the text, or save the file as .txt. PDF and Word stay on your PC.</p></details>" +
      "<details><summary>Is this Best Military Resume?</summary><p>No. DutyLine is a local workshop with a similar setup path. It is not that company and it does not sign you into that site.</p></details>" +
      "<details><summary>Which branches?</summary><p>Army, Navy, Air Force, Marine Corps, Coast Guard, and Space Force, plus a path for a spouse or dependent. If a code is not in the list, type the duty title yourself.</p></details>" +
      "</section></main>";
  }

  function loginView() {
    const signup = ui.authMode === "signup";
    return header() + '<main class="wrap"><section class="card auth-card"><p class="kicker" style="text-align:center">Saved on this PC</p><h1>My resume</h1>' +
      '<p class="lede" style="text-align:center;margin-left:auto;margin-right:auto">This name and password only unlock the copy stored in this browser. They do not sign you into any website.</p>' +
      banner() +
      (signup ? field("Full name", '<input id="su-name" type="text" autocomplete="name" placeholder="Full name">') : "") +
      field("Email", '<input id="su-email" type="email" autocomplete="username" placeholder="Email address">') +
      field("Password", '<input id="su-pass" type="' + (ui.showPass ? "text" : "password") + '" autocomplete="' + (signup ? "new-password" : "current-password") + '" placeholder="' + (signup ? "Create a password (6+ characters)" : "Password") + '">' +
        '<button class="btn ghost small" type="button" data-action="toggle-pass" style="margin-top:8px">' + (ui.showPass ? "Hide password" : "Show password") + "</button>",
        signup ? "At least 6 characters. A few words together works well." : "") +
      '<button class="btn" type="button" data-action="' + (signup ? "signup" : "signin") + '" style="width:100%;margin-top:8px">' + (signup ? "Create free account" : "Sign in") + "</button>" +
      '<p style="text-align:center"><button class="linkish" type="button" data-action="auth-mode">' + (signup ? "Have an account already? Sign in" : "Need an account? Create one") + "</button></p>" +
      '<p class="help" style="text-align:center">Google and LinkedIn sign-in belong to the public site. This copy cannot use them offline.</p>' +
      "</section></main>";
  }

  function exampleView() {
    const profile = blankProfile({ name: "Alex Rivera", email: "alex.rivera.example@email.com" });
    fillSample(profile);
    const model = resumeModel(profile, "civilian");
    return header() + '<main class="wrap"><p class="kicker">Fictional example</p><h1>Alex Rivera</h1>' +
      '<p class="lede">A practice Army 25B resume. The second tour still has service shorthand so you can see what Translate changes.</p>' +
      '<div class="actions noprint" style="margin-bottom:12px"><button class="btn" type="button" data-action="use-sample">Use this sample in my resume</button></div>' +
      resumeHtml(model) + "</main>";
  }

  function stepNav(profile) {
    const current = STEPS.indexOf(profile.step);
    return '<div class="steps noprint">' + STEPS.map(function (step, index) {
      const cls = index < current || (profile.finished && step !== profile.step) ? "done" : index === current ? "current" : "";
      const locked = index > current && !profile.finished;
      const mark = index < current || (profile.finished && step !== profile.step) ? "✓ " : "";
      return '<button type="button" class="step ' + cls + '" data-action="goto-step" data-step="' + step + '"' + (locked ? " disabled" : "") + ">" + mark + STEP_LABEL[step].toUpperCase() + "</button>";
    }).join("") + "</div>";
  }

  function wizardFoot(profile, primary) {
    const index = STEPS.indexOf(profile.step);
    return '<div class="footer-row noprint">' +
      (index > 0 ? '<button class="btn secondary" type="button" data-action="back">← Back</button>' : "<span></span>") +
      '<span style="display:flex;gap:8px;flex-wrap:wrap">' +
      (profile.finished ? '<button class="btn ghost" type="button" data-action="to-dash">Dashboard</button>' : "") +
      '<button class="btn" type="button" data-action="continue">' + (primary || "Continue →") + "</button></span></div>";
  }

  function welcomeBody() {
    return '<div class="center-copy"><h2>Let\'s get you a recruiter-ready resume.</h2><p>Pick the path that fits where you are right now.</p></div>' +
      choice("Got a resume?", "Paste it, or upload a .txt file. DutyLine lifts the longer lines into bullets you can edit.", "Upload resume", "resume") +
      choice("Got military evals?", "EPRs, FITREPs, NCOERs, OPRs. Paste them and pull the accomplishment lines into civilian language yourself.", "Upload evals", "evals") +
      choice("Starting from scratch?", "No problem. Tell DutyLine about your service and build the draft with you.", "Start fresh", "fresh") +
      '<p class="help" style="text-align:center;margin-top:16px">Or load a fictional practice profile and click around before you enter your own record.</p>' +
      '<p style="text-align:center"><button class="btn ghost" type="button" data-action="load-practice">Load the Alex Rivera practice profile</button></p>';
  }

  function choice(title, copy, button, method) {
    return '<div class="choice"><div><strong>' + title + "</strong><p>" + copy + "</p></div>" +
      '<button class="btn secondary" type="button" data-action="choose-method" data-method="' + method + '">' + button + " →</button></div>";
  }

  function uploadBody(profile) {
    if (profile.method === "fresh") {
      return '<div class="center-copy" style="text-align:left"><p><button class="linkish" type="button" data-action="change-method">Change method</button></p>' +
        "<h2>No documents? No problem.</h2><p>You can build the resume from scratch in the next steps.</p>" +
        '<button class="btn" type="button" data-action="manual-entry">Start manual entry →</button></div>' +
        wizardFoot(profile, "Continue →");
    }
    const label = profile.method === "evals" ? "Paste evaluation text" : "Paste resume text";
    return '<p><button class="linkish" type="button" data-action="change-method">Change method</button></p><h2>' + label + "</h2>" +
      '<p class="help">.txt files can be read here. For PDF or Word, paste the text. It stays in this browser.</p>' +
      '<input type="file" data-file="upload" accept=".txt,.md,.text">' +
      (profile.uploadName ? '<p class="help">Loaded ' + esc(profile.uploadName) + "</p>" : "") +
      '<label class="field"><span>Text</span><textarea data-field="uploadText" placeholder="Paste the resume or evaluation text">' + esc(profile.uploadText) + "</textarea></label>" +
      wizardFoot(profile, "Use this text →");
  }

  function detailsBody(profile) {
    const chips = DUTY.fields.map(function (fieldName) {
      const on = profile.careerFields.some(function (item) { return item.toLowerCase() === fieldName.toLowerCase(); });
      return '<button type="button" class="chip' + (on ? " on" : "") + '" data-action="toggle-field" data-value="' + esc(fieldName) + '">' + esc(fieldName) + "</button>";
    }).join("");
    const custom = profile.careerFields.filter(function (fieldName) {
      return !DUTY.fields.some(function (item) { return item.toLowerCase() === fieldName.toLowerCase(); });
    }).map(function (fieldName) {
      return '<button type="button" class="chip on" data-action="toggle-field" data-value="' + esc(fieldName) + '">' + esc(fieldName) + "</button>";
    }).join("");
    return "<h2>Additional details</h2><p class=\"help\">These choices steer the summary, the skills list, and the federal series hint.</p>" +
      '<p class="field-label">Desired job field / career goal</p><div class="chips">' + chips + custom + "</div>" +
      '<div class="row-actions"><input id="career-custom" type="text" placeholder="Type a career field: cyber, logistics, nursing…" style="flex:1"><button class="btn secondary" type="button" data-action="add-career">Add</button></div>' +
      '<p class="help">If yours is not listed, add it.</p>' +
      '<div class="grid-2">' +
      field("Security clearance", '<select data-field="clearance">' + options(DUTY.clearances, profile.clearance) + "</select>", "Highest level, active or expired.") +
      field("Veterans preference", '<select data-field="veteransPreference">' + options(DUTY.veteranPrefs, profile.veteransPreference) + "</select>", "For federal applications. Confirm the category you can claim.") +
      "</div>" +
      '<div class="callout"><strong>Why this is here.</strong><p class="help">The resume can show a clearance and a preference line, or leave them off. You choose that later.</p></div>' +
      wizardFoot(profile);
  }

  function militaryBody(profile) {
    const mil = profile.military;
    const hit = lookupCode(mil.branch, mil.code);
    const hint = hit
      ? hit.title + ". Civilian title: " + titleFor(hit, mil.payGrade) + "."
      : (mil.code.trim() ? "That code is not in the saved list. Type the duty title yourself." : "Try 25B, IT, 68W, or 1D7X1.");
    return "<h2>Service</h2>" +
      field("I am a", '<select data-field="military.affiliation">' + options(DUTY.affiliations, mil.affiliation) + "</select>") +
      '<div class="grid-2">' +
      field("Branch", '<select data-field="military.branch">' + options(DUTY.branches, mil.branch) + "</select>") +
      field("Pay grade", '<select data-field="military.payGrade">' + options(gradesFor(mil.branch), mil.payGrade) + "</select>", rankName(profile)) +
      "</div>" +
      field("Specialty code", textInput("military.code", mil.code, "text", "25B, IT, 0311, 1D7X1"), '<span id="code-hint">' + esc(hint) + "</span>") +
      '<p><button class="btn secondary small" type="button" data-action="apply-code">Use the suggested titles</button></p>' +
      field("Duty title", textInput("military.codeTitle", mil.codeTitle, "text", "Information Technology Specialist")) +
      field("Civilian title", textInput("military.civilianTitle", mil.civilianTitle, "text", "IT support supervisor"), "A title a recruiter would type into a search box.") +
      '<div class="grid-2">' +
      field("Start", '<input type="month" data-field="military.start" value="' + esc(mil.start) + '">') +
      field("End", '<input type="month" data-field="military.end" value="' + esc(mil.end) + '"' + (mil.current ? " disabled" : "") + ">") +
      "</div>" +
      '<label class="check"><input type="checkbox" data-field="military.current"' + (mil.current ? " checked" : "") + "> Still serving in this role</label>" +
      wizardFoot(profile);
  }

  function referralBody(profile) {
    return "<h2>What brought you here?</h2><p class=\"help\">Optional. It stays in the profile and does not go on the resume.</p>" +
      field("Referral", '<select data-field="referral"><option value="">Choose one</option>' + options(DUTY.referrals, profile.referral) + "</select>") +
      wizardFoot(profile);
  }

  function processBody(profile) {
    return "<h2>Where this resume is headed</h2>" +
      field("Target", '<select data-field="process.target">' + options(DUTY.targets, profile.process.target) + "</select>") +
      field("Timeline", '<select data-field="process.timeline">' + options(DUTY.timelines, profile.process.timeline) + "</select>") +
      field("Years of service", textInput("process.years", profile.process.years, "number", "8"), "Used in the summary. Leave blank if you would rather not state it.") +
      wizardFoot(profile);
  }

  function contactBody(profile) {
    const c = profile.contact;
    return "<h2>Contact</h2><p class=\"help\">This is the header of the resume.</p>" +
      field("Full name", textInput("contact.fullName", c.fullName)) +
      '<div class="grid-2">' +
      field("Email", textInput("contact.email", c.email, "email")) +
      field("Phone", textInput("contact.phone", c.phone, "text", "(555) 010-0148")) +
      "</div>" +
      '<div class="grid-2">' +
      field("City", textInput("contact.city", c.city)) +
      field("State", textInput("contact.state", c.state, "text", "AL")) +
      "</div>" +
      field("LinkedIn URL", textInput("contact.linkedin", c.linkedin, "url", "https://"), "Optional. Only an http or https link is printed.") +
      wizardFoot(profile);
  }

  function summaryBody(profile) {
    return "<h2>Summary</h2><p class=\"help\">Edit this. The draft is a starting sentence, not a finished claim.</p>" +
      '<label class="field"><span>Professional summary</span><textarea data-field="summary">' + esc(profile.summary) + "</textarea></label>" +
      '<button class="btn secondary" type="button" data-action="regen-summary">Replace with a fresh draft</button>' +
      wizardFoot(profile);
  }

  function educationBody(profile) {
    const rows = profile.education.map(function (item, index) {
      return '<div class="callout">' +
        field("School", textInput("education." + index + ".school", item.school)) +
        '<div class="grid-2">' +
        field("Degree", textInput("education." + index + ".degree", item.degree, "text", "AAS, BS, certificate")) +
        field("Field", textInput("education." + index + ".field", item.field)) +
        "</div>" +
        field("Year", textInput("education." + index + ".year", item.year, "text", "2022")) +
        '<button class="btn ghost small" type="button" data-action="remove-edu" data-index="' + index + '">Remove</button></div>';
    }).join("");
    return "<h2>Education</h2><p class=\"help\">Skip this if you have nothing you want on the resume yet.</p>" + rows +
      '<button class="btn secondary" type="button" data-action="add-edu">Add school</button>' + wizardFoot(profile);
  }

  function skillsBody(profile) {
    const suggested = suggestions(profile);
    const all = suggested.concat(profile.skills.filter(function (skill) {
      return !suggested.some(function (item) { return item.toLowerCase() === skill.toLowerCase(); });
    }));
    const chips = all.map(function (skill) {
      const on = profile.skills.some(function (item) { return item.toLowerCase() === skill.toLowerCase(); });
      return '<button type="button" class="chip' + (on ? " on" : "") + '" data-action="toggle-skill" data-value="' + esc(skill) + '">' + esc(skill) + "</button>";
    }).join("");
    return "<h2>Skills</h2><p class=\"help\">Turn on the ones you have actually used. Add your own.</p><div class=\"chips\">" + chips + "</div>" +
      '<div class="row-actions"><input id="skill-custom" type="text" placeholder="Add a skill" style="flex:1"><button class="btn secondary" type="button" data-action="add-skill">Add</button></div>' +
      wizardFoot(profile);
  }

  function certsBody(profile) {
    const ideas = DUTY.certIdeas.map(function (cert) {
      const on = profile.certs.some(function (item) { return item.name.toLowerCase() === cert.name.toLowerCase(); });
      return '<button type="button" class="chip' + (on ? " on" : "") + '" data-action="toggle-cert" data-name="' + esc(cert.name) + '" data-issuer="' + esc(cert.issuer) + '">' + esc(cert.name) + "</button>";
    }).join("");
    const rows = profile.certs.map(function (item, index) {
      return '<div class="callout grid-2">' +
        field("Certificate", textInput("certs." + index + ".name", item.name)) +
        field("Issuer", textInput("certs." + index + ".issuer", item.issuer)) +
        field("Year", textInput("certs." + index + ".year", item.year)) +
        '<button class="btn ghost small" type="button" data-action="remove-cert" data-index="' + index + '">Remove</button></div>';
    }).join("");
    return "<h2>Certificates</h2><div class=\"chips\">" + ideas + "</div>" + rows +
      '<button class="btn secondary" type="button" data-action="add-cert">Add another</button>' + wizardFoot(profile);
  }

  function experienceBody(profile) {
    const blocks = profile.experience.map(function (job, index) {
      return '<article class="callout"><h3>Role ' + (index + 1) + "</h3>" +
        field("Civilian title", textInput("experience." + index + ".civilianTitle", job.civilianTitle, "text", "IT support supervisor")) +
        field("Duty title, for your notes", textInput("experience." + index + ".dutyTitle", job.dutyTitle)) +
        '<div class="grid-2">' +
        field("Organization", textInput("experience." + index + ".org", job.org, "text", "U.S. Army")) +
        field("Location", textInput("experience." + index + ".location", job.location)) +
        "</div>" +
        '<div class="grid-2">' +
        field("Start", '<input type="month" data-field="experience.' + index + '.start" value="' + esc(job.start) + '">') +
        field("End", '<input type="month" data-field="experience.' + index + '.end" value="' + esc(job.end) + '"' + (job.current ? " disabled" : "") + ">") +
        "</div>" +
        '<label class="check"><input type="checkbox" data-field="experience.' + index + '.current"' + (job.current ? " checked" : "") + "> Current role</label>" +
        "<p class=\"field-label\" style=\"margin-top:12px\">Federal details, optional</p>" +
        '<div class="grid-2">' +
        field("Hours per week", textInput("experience." + index + ".hours", job.hours, "text", "40+")) +
        field("Supervisor", textInput("experience." + index + ".supervisor", job.supervisor)) +
        "</div>" +
        field("Supervisor phone", textInput("experience." + index + ".superPhone", job.superPhone)) +
        '<label class="field"><span>Bullets, one per line</span><textarea data-field="experience.' + index + '.bullets">' + esc((job.bullets || []).join("\n")) + "</textarea></label>" +
        '<div class="row-actions"><button class="btn secondary small" type="button" data-action="translate-exp" data-index="' + index + '">Translate jargon in this role</button>' +
        '<button class="btn ghost small" type="button" data-action="sample-bullets" data-index="' + index + '">Insert starter bullets</button>' +
        '<button class="btn ghost small" type="button" data-action="remove-exp" data-index="' + index + '">Remove role</button></div></article>';
    }).join("");
    return "<h2>Experience</h2><p class=\"help\">One block per tour or civilian job. Translate jargon when the bullet still says what you did.</p>" + blocks +
      '<button class="btn secondary" type="button" data-action="add-exp">Add another role</button>' + wizardFoot(profile);
  }

  function resumeBody(profile) {
    const model = resumeModel(profile, ui.resumeKind);
    return '<div class="row-actions noprint"><button class="chip' + (ui.resumeKind === "civilian" ? " on" : "") + '" type="button" data-action="resume-kind" data-kind="civilian">Civilian</button>' +
      '<button class="chip' + (ui.resumeKind === "federal" ? " on" : "") + '" type="button" data-action="resume-kind" data-kind="federal">Federal</button>' +
      '<button class="btn small" type="button" data-action="print">Print / save PDF</button>' +
      '<button class="btn secondary small" type="button" data-action="copy-resume">Copy text</button></div>' +
      (ui.resumeKind === "federal" ? federalHelp(profile) : "") +
      resumeHtml(model) + wizardFoot(profile);
  }

  function preferencesBody(profile) {
    const pref = profile.preferences;
    return "<h2>Preferences</h2><p class=\"help\">These stay with the profile. Workplace and location do not print unless you put them in the summary.</p>" +
      field("Workplace", '<select data-field="preferences.workplace">' + options(DUTY.workplaces, pref.workplace) + "</select>") +
      field("Open to relocating", '<select data-field="preferences.relocate">' + options(DUTY.relocates, pref.relocate) + "</select>") +
      field("Places you would work", textInput("preferences.locations", pref.locations, "text", "Huntsville, AL; remote")) +
      field("Citizenship on the federal resume", '<select data-field="preferences.citizenship"><option value="">Leave off the resume</option><option value="U.S. citizen"' + (pref.citizenship === "U.S. citizen" ? " selected" : "") + ">U.S. citizen</option></select>", "Only prints on the federal draft, and only if you choose it.") +
      '<label class="check"><input type="checkbox" data-field="preferences.showClearance"' + (pref.showClearance ? " checked" : "") + "> Show clearance on the resume</label>" +
      wizardFoot(profile, "Finish setup →");
  }

  function completeBody(profile) {
    const scored = scoreProfile(profile);
    return '<div class="center-copy"><h2>Setup is saved in this browser.</h2>' +
      "<p>You have a civilian draft, a federal draft, a cover letter page, a score of " + scored.score + ", and a place to track applications.</p>" +
      '<button class="btn" type="button" data-action="to-dash">Open my dashboard</button></div>';
  }

  function wizard(profile) {
    const index = Math.max(0, STEPS.indexOf(profile.step));
    const pct = Math.round(((index + 1) / STEPS.length) * 100);
    const bodies = {
      welcome: welcomeBody, upload: uploadBody, details: detailsBody, military: militaryBody,
      referral: referralBody, process: processBody, contact: contactBody, summary: summaryBody,
      education: educationBody, skills: skillsBody, certs: certsBody, experience: experienceBody,
      resume: resumeBody, preferences: preferencesBody, complete: completeBody
    };
    const body = (bodies[profile.step] || welcomeBody)(profile);
    return header() + '<main class="wrap"><div class="progress-head noprint"><h1>Setup progress</h1><span class="pct">' + pct + '%</span></div>' +
      '<p class="local-note noprint">Local copy on this PC. This is not Best Military Resume, and nothing you type is sent there.</p>' +
      '<div class="bar noprint" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
      stepNav(profile) + '<section class="card">' + banner() + body + "</section></main>";
  }

  function dashOverview(profile) {
    const scored = scoreProfile(profile);
    return "<h2>Overview</h2><p class=\"lede\">" + esc(profile.contact.fullName || "Your resume") + " · " + esc(profile.careerFields.join(", ") || "No career field yet") + "</p>" +
      '<p class="score-num ' + scoreClass(scored.score) + '">' + scored.score + "</p><p class=\"help\">Resume score. Open Score for the reasons.</p>" +
      "<ul><li>Clearance: " + esc(profile.clearance) + "</li><li>Preference: " + esc(profile.veteransPreference) + "</li><li>Target: " + esc(profile.process.target) + "</li><li>Tracked jobs: " + profile.jobs.length + "</li></ul>" +
      '<div class="row-actions"><button class="btn" type="button" data-action="dash" data-tab="resume">Open resume</button>' +
      '<button class="btn secondary" type="button" data-action="edit-setup">Edit setup</button>' +
      '<button class="btn ghost" type="button" data-action="export-profile">Download backup</button></div>' +
      '<p class="help" style="margin-top:12px">Load a backup <input type="file" data-file="import" accept="application/json,.json"></p>' +
      '<p><button class="btn ghost small" type="button" data-action="load-practice">Replace with the practice profile</button> ' +
      '<button class="btn ghost small" type="button" data-action="reset-profile">Clear this account\'s resume</button></p>';
  }

  function scoreClass(score) {
    if (score >= 80) return "good";
    if (score >= 60) return "mid";
    return "low";
  }

  function dashResume(profile) {
    const model = resumeModel(profile, ui.resumeKind);
    return '<div class="row-actions noprint"><button class="chip' + (ui.resumeKind === "civilian" ? " on" : "") + '" type="button" data-action="resume-kind" data-kind="civilian">Civilian</button>' +
      '<button class="chip' + (ui.resumeKind === "federal" ? " on" : "") + '" type="button" data-action="resume-kind" data-kind="federal">Federal</button>' +
      '<button class="btn small" type="button" data-action="print">Print / save PDF</button>' +
      '<button class="btn secondary small" type="button" data-action="copy-resume">Copy text</button>' +
      '<button class="btn ghost small" type="button" data-action="translate-all">Translate jargon in all bullets</button></div>' +
      (ui.resumeKind === "federal" ? federalHelp(profile) : "") +
      resumeHtml(model);
  }

  function dashScore(profile) {
    const scored = scoreProfile(profile);
    const notes = scored.notes.length
      ? scored.notes.map(function (note) {
        return "<article class=\"callout\"><strong>" + esc(note.title) + "</strong><p>" + esc(note.detail) + "</p><p class=\"help\">Up to " + note.points + " points in this draft.</p></article>";
      }).join("")
      : '<p class="notice">Nothing major is flagged. Read the bullets out loud once before you send them.</p>';
    return "<h2>Resume score</h2><p class=\"score-num " + scoreClass(scored.score) + "\">" + scored.score + "</p>" +
      "<p class=\"help\">About " + scored.words + " words. This is a checklist, not a recruiter's opinion.</p>" + notes +
      '<button class="btn secondary" type="button" data-action="translate-all">Translate jargon</button>';
  }

  function dashTailor(profile) {
    const result = ui.tailor.result;
    const resultHtml = result
      ? '<div class="callout"><p><strong>' + result.pct + "% of the posting words already appear.</strong></p>" +
        "<p>Already in the resume: " + esc(result.found.join(", ") || "none of the top words") + "</p>" +
        "<p>Not in the resume: " + esc(result.missing.join(", ") || "none") + "</p>" +
        "<p>" + esc(result.summary) + "</p>" +
        '<button class="btn small" type="button" data-action="use-tailored">Use this as my summary</button></div>'
      : "";
    return "<h2>Tailor to a job</h2><p class=\"help\">DutyLine only counts overlap. It will not invent a duty you did not list.</p>" +
      field("Job title", '<input id="tailor-title" type="text" data-draft="tailor-title" value="' + esc(ui.tailor.title) + '">') +
      field("Company", '<input id="tailor-company" type="text" data-draft="tailor-company" value="' + esc(ui.tailor.company) + '">') +
      '<label class="field"><span>Job post</span><textarea id="tailor-text" data-draft="tailor-text">' + esc(ui.tailor.text) + "</textarea></label>" +
      '<div class="row-actions"><button class="btn" type="button" data-action="analyze">Compare</button>' +
      '<button class="btn secondary" type="button" data-action="save-tailor-job">Save to tracker</button></div>' + resultHtml;
  }

  function dashLetter(profile) {
    const letter = ensureLetter(profile);
    const paper = letter.body
      ? '<article class="resume-paper" id="print-sheet"><pre style="white-space:pre-wrap;font-family:Georgia, \'Times New Roman\', serif;margin:0">' + esc(letter.body) + "</pre></article>"
      : '<article class="resume-paper" id="print-sheet"><p>Write a draft, then read it before you send it.</p></article>';
    return '<div class="noprint"><h2>Cover letter</h2><p class="help">The draft uses your name, title, and up to two bullets already on the resume. Edit any sentence that overstates the job.</p>' +
      '<div class="grid-2">' +
      field("Company or agency", textInput("letter.company", letter.company, "text", "Agency or company")) +
      field("Role", textInput("letter.role", letter.role, "text", "Job title from the announcement")) +
      "</div>" +
      field("Greeting name", textInput("letter.manager", letter.manager, "text", "Hiring Manager")) +
      '<label class="check"><input type="checkbox" data-field="letter.federal"' + (letter.federal ? " checked" : "") + "> Include federal preference, clearance, and series lines</label>" +
      '<div class="row-actions"><button class="btn" type="button" data-action="write-letter">Write a draft</button>' +
      '<button class="btn secondary" type="button" data-action="copy-letter">Copy</button>' +
      '<button class="btn ghost" type="button" data-action="print">Print / save PDF</button></div>' +
      '<label class="field"><span>Letter</span><textarea data-field="letter.body">' + esc(letter.body) + "</textarea></label></div>" +
      paper;
  }

  function dashPitch(profile) {
    if (!profile.pitch.short) profile.pitch = buildPitch(profile);
    return "<h2>Pitch and LinkedIn</h2><p class=\"help\">Edit these. Replace only if you want the draft back.</p>" +
      '<label class="field"><span>About 15 seconds</span><textarea data-field="pitch.short">' + esc(profile.pitch.short) + "</textarea></label>" +
      '<label class="field"><span>About 45 seconds</span><textarea data-field="pitch.long">' + esc(profile.pitch.long) + "</textarea></label>" +
      '<label class="field"><span>LinkedIn About</span><textarea data-field="pitch.linkedin">' + esc(profile.pitch.linkedin) + "</textarea></label>" +
      '<button class="btn secondary" type="button" data-action="regen-pitch">Replace with a fresh draft</button>';
  }

  function dashJobs(profile) {
    const rows = profile.jobs.map(function (job, index) {
      return "<tr><td>" + textInput("jobs." + index + ".company", job.company) + "</td><td>" + textInput("jobs." + index + ".role", job.role) +
        "</td><td><select data-field=\"jobs." + index + ".status\">" + options(DUTY.jobStatuses, job.status) + "</select></td><td>" +
        '<input type="date" data-field="jobs.' + index + '.date" value="' + esc(job.date || "") + '"></td><td>' +
        textInput("jobs." + index + ".notes", job.notes) + '</td><td><button class="btn ghost small" type="button" data-action="remove-job" data-index="' + index + '">Remove</button></td></tr>';
    }).join("");
    return "<h2>Job tracker</h2>" +
      (rows ? '<table class="table"><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Date</th><th>Notes</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>" : "<p>No applications yet.</p>") +
      "<h3>Add</h3>" +
      '<div class="grid-2">' +
      field("Company", '<input id="job-company" type="text" placeholder="Company">') +
      field("Role", '<input id="job-role" type="text" placeholder="Role">') +
      "</div>" +
      '<button class="btn" type="button" data-action="add-job">Add to tracker</button>';
  }

  function dashLookup() {
    const hit = ui.lookup.hit;
    const body = hit
      ? "<article class=\"callout\"><h3>" + esc(hit.code) + " · " + esc(hit.title) + "</h3><p>" + esc(hit.branch) + "</p><p>Civilian: " + esc(hit.civilian) + "</p><p>With more responsibility: " + esc(hit.lead) + "</p><p>Skills: " + esc(hit.skills.join(", ")) + "</p></article>"
      : (ui.lookup.code ? "<p>No saved code for that branch. You can still type the title in setup.</p>" : "<p>Look up a code before you commit to a civilian title.</p>");
    return "<h2>Code lookup</h2>" +
      field("Branch", '<select id="lookup-branch">' + options(DUTY.branches, ui.lookup.branch) + "</select>") +
      field("Code", '<input id="lookup-code" type="text" value="' + esc(ui.lookup.code) + '" placeholder="25B">') +
      '<button class="btn" type="button" data-action="run-lookup">Look up</button>' + body;
  }

  function dashboard(profile) {
    if (!profile.letter || profile.preferences.citizenship == null) {
      withUser(function (account) { ensureLetter(account.profile); });
      profile = session().profile;
    }
    const tabs = [
      ["overview", "Overview"],
      ["resume", "Resume"],
      ["score", "Score"],
      ["tailor", "Tailor"],
      ["letter", "Cover letter"],
      ["pitch", "Pitch"],
      ["jobs", "Job tracker"],
      ["lookup", "Code lookup"]
    ];
    const pages = {
      overview: dashOverview,
      resume: dashResume,
      score: dashScore,
      tailor: dashTailor,
      letter: dashLetter,
      pitch: dashPitch,
      jobs: dashJobs,
      lookup: dashLookup
    };
    const page = (pages[ui.dash] || dashOverview)(profile);
    return header() + '<main class="wrap"><div class="dash"><aside class="side noprint">' +
      tabs.map(function (tab) {
        return '<button type="button" class="' + (ui.dash === tab[0] ? "on" : "") + '" data-action="dash" data-tab="' + tab[0] + '">' + tab[1] + "</button>";
      }).join("") +
      '<button type="button" data-action="edit-setup">Edit setup</button></aside><section class="panel card">' + banner() + page + "</section></div></main>";
  }

  function render() {
    const root = document.getElementById("app");
    const route = location.hash || "#/";
    if (!window.DUTY) {
      root.textContent = "DutyLine could not load its data file.";
      return;
    }
    ensureLocalUser();
    let html;
    if (route.indexOf("#/login") === 0) {
      location.hash = "#/app";
      return;
    }
    if (route.indexOf("#/example") === 0) html = exampleView();
    else if (route.indexOf("#/app") === 0) {
      const profile = session().profile;
      const showDash = profile.finished && !profile.editing;
      html = showDash ? dashboard(profile) : wizard(profile);
      const key = showDash ? "dash:" + ui.dash : profile.step;
      if (ui.scrollKey !== key) {
        ui.scrollKey = key;
        window.scrollTo(0, 0);
      }
    } else html = homeView();
    root.innerHTML = html;
    const alert = root.querySelector("[role=alert]");
    if (alert) alert.scrollIntoView({ block: "nearest" });
  }

  function go(hash) {
    ui.error = "";
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function applyTheme(theme) {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("dutyline.theme", theme);
  }

  async function onClick(event) {
    const btn = event.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    ui.notice = "";
    if (action === "go") return go(btn.dataset.hash);
    if (action === "theme") {
      applyTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
      render();
      return;
    }
    if (action === "toggle-pass") {
      const input = document.getElementById("su-pass");
      ui.showPass = !ui.showPass;
      if (input) input.type = ui.showPass ? "text" : "password";
      btn.textContent = ui.showPass ? "Hide password" : "Show password";
      return;
    }
    if (action === "auth-mode") {
      ui.authMode = ui.authMode === "signup" ? "signin" : "signup";
      ui.error = "";
      render();
      return;
    }
    if (action === "signup" || action === "signin") {
      await submitAuth(action);
      return;
    }
    if (action === "use-sample") {
      loadPractice();
      return;
    }
    const user = session();
    if (!user && action !== "run-lookup") return;
    if (action === "choose-method") {
      withUser(function (account) {
        account.profile.method = btn.dataset.method;
        account.profile.step = "upload";
      });
      ui.error = "";
      render();
      return;
    }
    if (action === "change-method") {
      withUser(function (account) { account.profile.step = "welcome"; });
      render();
      return;
    }
    if (action === "manual-entry") {
      withUser(function (account) { account.profile.step = "details"; });
      render();
      return;
    }
    if (action === "continue") return continueStep();
    if (action === "back") {
      withUser(function (account) {
        const index = STEPS.indexOf(account.profile.step);
        if (index > 0) account.profile.step = STEPS[index - 1];
      });
      ui.error = "";
      render();
      return;
    }
    if (action === "goto-step") return gotoStep(btn.dataset.step);
    if (action === "to-dash") {
      withUser(function (account) {
        account.profile.editing = false;
        if (account.profile.finished) account.profile.step = "complete";
      });
      ui.dash = "overview";
      go("#/app");
      return;
    }
    if (action === "edit-setup") {
      withUser(function (account) {
        account.profile.editing = true;
        account.profile.step = "details";
      });
      render();
      return;
    }
    if (action === "toggle-field") return toggleIn("careerFields", btn.dataset.value);
    if (action === "add-career") return addCustom("career-custom", "careerFields");
    if (action === "toggle-skill") return toggleIn("skills", btn.dataset.value);
    if (action === "add-skill") return addCustom("skill-custom", "skills");
    if (action === "add-edu") {
      withUser(function (account) {
        account.profile.education.push({ id: crypto.randomUUID(), school: "", degree: "", field: "", year: "" });
      });
      render();
      return;
    }
    if (action === "remove-edu") return removeAt("education", btn.dataset.index);
    if (action === "add-cert") {
      withUser(function (account) {
        account.profile.certs.push({ id: crypto.randomUUID(), name: "", issuer: "", year: "" });
      });
      render();
      return;
    }
    if (action === "remove-cert") return removeAt("certs", btn.dataset.index);
    if (action === "toggle-cert") return toggleCert(btn.dataset.name, btn.dataset.issuer);
    if (action === "add-exp") {
      withUser(function (account) { account.profile.experience.push(emptyJob(account.profile)); });
      render();
      return;
    }
    if (action === "remove-exp") return removeAt("experience", btn.dataset.index);
    if (action === "translate-exp") return translateExp(Number(btn.dataset.index));
    if (action === "translate-all") {
      withUser(function (account) {
        account.profile.experience.forEach(function (job) {
          job.bullets = (job.bullets || []).map(translateLine);
        });
      });
      ui.notice = "Jargon in the bullets was rewritten. Read every line before you send it.";
      render();
      return;
    }
    if (action === "sample-bullets") {
      withUser(function (account) {
        const job = account.profile.experience[Number(btn.dataset.index)];
        if (job) job.bullets = stockBullets(account.profile);
      });
      render();
      return;
    }
    if (action === "apply-code") {
      withUser(function (account) {
        const hit = lookupCode(account.profile.military.branch, account.profile.military.code);
        if (!hit) {
          ui.error = "No saved code for that branch. Type the duty title yourself.";
          return;
        }
        account.profile.military.codeTitle = hit.title;
        account.profile.military.civilianTitle = titleFor(hit, account.profile.military.payGrade);
        ui.notice = "Titles filled from " + hit.code + ". Change them if they overstate the job.";
      });
      render();
      return;
    }
    if (action === "regen-summary") {
      withUser(function (account) { account.profile.summary = buildSummary(account.profile); });
      render();
      return;
    }
    if (action === "write-letter") {
      withUser(function (account) {
        const letter = ensureLetter(account.profile);
        const company = document.querySelector('[data-field="letter.company"]');
        const role = document.querySelector('[data-field="letter.role"]');
        const manager = document.querySelector('[data-field="letter.manager"]');
        if (company) letter.company = company.value;
        if (role) letter.role = role.value;
        if (manager) letter.manager = manager.value;
        letter.body = buildLetter(account.profile);
      });
      ui.notice = "Draft written from the resume. Read it before you send it.";
      render();
      return;
    }
    if (action === "copy-letter") {
      const body = session().profile.letter && session().profile.letter.body;
      if (!body) {
        ui.error = "Write a draft first.";
        render();
        return;
      }
      copyText(body);
      return;
    }
    if (action === "regen-pitch") {
      withUser(function (account) { account.profile.pitch = buildPitch(account.profile); });
      render();
      return;
    }
    if (action === "resume-kind") {
      ui.resumeKind = btn.dataset.kind;
      render();
      return;
    }
    if (action === "print") {
      window.print();
      return;
    }
    if (action === "copy-resume") {
      const profile = session().profile;
      copyText(resumePlain(resumeModel(profile, ui.resumeKind)));
      return;
    }
    if (action === "dash") {
      ui.dash = btn.dataset.tab;
      render();
      return;
    }
    if (action === "analyze") return runAnalyze();
    if (action === "use-tailored") {
      if (!ui.tailor.result) return;
      withUser(function (account) { account.profile.summary = ui.tailor.result.summary; });
      ui.notice = "Summary replaced. Read it before you print.";
      render();
      return;
    }
    if (action === "save-tailor-job") return saveTailorJob();
    if (action === "add-job") return addJob();
    if (action === "remove-job") return removeAt("jobs", btn.dataset.index);
    if (action === "run-lookup") {
      ui.lookup.branch = document.getElementById("lookup-branch").value;
      ui.lookup.code = document.getElementById("lookup-code").value;
      ui.lookup.hit = lookupCode(ui.lookup.branch, ui.lookup.code);
      render();
      return;
    }
    if (action === "load-practice") return loadPractice();
    if (action === "export-profile") return exportProfile();
    if (action === "reset-profile") return resetProfile();
  }

  async function submitAuth(action) {
    const email = (document.getElementById("su-email").value || "").trim().toLowerCase();
    const password = document.getElementById("su-pass").value || "";
    const name = document.getElementById("su-name") ? document.getElementById("su-name").value.trim() : "";
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      ui.error = "Enter an email address.";
      render();
      return;
    }
    if (password.length < 6) {
      ui.error = "Use at least 6 characters.";
      render();
      return;
    }
    const db = load();
    if (action === "signup") {
      if (!name) {
        ui.error = "Enter your name.";
        render();
        return;
      }
      if (db.users.some(function (user) { return user.email === email; })) {
        ui.error = "That email already has an account in this browser.";
        render();
        return;
      }
      const user = {
        id: crypto.randomUUID(),
        name: name,
        email: email,
        passHash: await hashPass(password),
        profile: blankProfile({ name: name, email: email })
      };
      db.users.push(user);
      db.sessionUserId = user.id;
      save(db);
      go("#/app");
      return;
    }
    const user = db.users.find(function (item) { return item.email === email; });
    if (!user || user.passHash !== await hashPass(password)) {
      ui.error = "That email and password do not match an account on this PC.";
      render();
      return;
    }
    db.sessionUserId = user.id;
    save(db);
    go("#/app");
  }

  function continueStep() {
    let message = "";
    withUser(function (account) {
      const profile = account.profile;
      message = validate(profile);
      if (message) return;
      if (profile.step === "upload") absorbUpload(profile);
      const index = STEPS.indexOf(profile.step);
      const next = STEPS[index + 1];
      if (!next) return;
      enterStep(profile, next);
      profile.step = next;
      if (next === "complete") {
        profile.finished = true;
        profile.editing = false;
      }
    });
    ui.error = message;
    if (!message && session() && session().profile.step === "complete" && !session().profile.editing) {
      ui.dash = "overview";
    }
    render();
  }

  function gotoStep(step) {
    if (STEPS.indexOf(step) === -1) return;
    withUser(function (account) {
      const current = STEPS.indexOf(account.profile.step);
      const target = STEPS.indexOf(step);
      if (target > current && !account.profile.finished) return;
      enterStep(account.profile, step);
      account.profile.step = step;
      if (account.profile.finished) account.profile.editing = step !== "complete";
    });
    ui.error = "";
    render();
  }

  function toggleIn(listName, value) {
    withUser(function (account) {
      const list = account.profile[listName];
      const index = list.findIndex(function (item) { return item.toLowerCase() === value.toLowerCase(); });
      if (index >= 0) list.splice(index, 1);
      else list.push(value);
    });
    render();
  }

  function addCustom(inputId, listName) {
    const input = document.getElementById(inputId);
    const value = (input && input.value || "").trim();
    if (!value) return;
    toggleIn(listName, value);
  }

  function removeAt(listName, index) {
    withUser(function (account) {
      account.profile[listName].splice(Number(index), 1);
    });
    render();
  }

  function toggleCert(name, issuer) {
    withUser(function (account) {
      const index = account.profile.certs.findIndex(function (item) { return item.name.toLowerCase() === name.toLowerCase(); });
      if (index >= 0) account.profile.certs.splice(index, 1);
      else account.profile.certs.push({ id: crypto.randomUUID(), name: name, issuer: issuer, year: "" });
    });
    render();
  }

  function translateExp(index) {
    withUser(function (account) {
      const job = account.profile.experience[index];
      if (!job) return;
      job.bullets = (job.bullets || []).map(translateLine);
    });
    ui.notice = "This role's bullets were rewritten. Read them before you send the resume.";
    render();
  }

  function loadPractice() {
    ensureLocalUser();
    const user = session();
    const dirty = user.profile.careerFields.length || user.profile.experience.length || user.profile.finished;
    if (dirty && !window.confirm("Replace the current profile with the fictional Alex Rivera resume?")) return;
    withUser(function (account) { fillSample(account.profile); });
    ui.notice = "Practice profile loaded. Alex Rivera is fictional.";
    ui.dash = "overview";
    go("#/app");
  }

  function resetProfile() {
    if (!window.confirm("Clear the resume stored in this browser for this account?")) return;
    withUser(function (account) {
      account.profile = blankProfile(account);
    });
    ui.notice = "Resume cleared.";
    render();
  }

  function exportProfile() {
    const user = session();
    if (!user) return;
    const blob = new Blob([JSON.stringify(user.profile, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "dutyline-profile.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importProfile(obj) {
    withUser(function (account) {
      const base = blankProfile(account);
      const incoming = obj || {};
      const next = Object.assign(base, incoming, {
        military: Object.assign(base.military, incoming.military || {}),
        process: Object.assign(base.process, incoming.process || {}),
        contact: Object.assign(base.contact, incoming.contact || {}),
        preferences: Object.assign(base.preferences, incoming.preferences || {}),
        pitch: Object.assign(base.pitch, incoming.pitch || {}),
        letter: Object.assign(base.letter, incoming.letter || {})
      });
      ["careerFields", "education", "skills", "certs", "experience", "jobs"].forEach(function (key) {
        next[key] = Array.isArray(incoming[key]) ? incoming[key] : [];
      });
      if (STEPS.indexOf(next.step) === -1) next.step = next.finished ? "complete" : "welcome";
      account.profile = next;
    });
    ui.notice = "Backup loaded into this account.";
    ui.dash = "overview";
    render();
  }

  function runAnalyze() {
    ui.tailor.title = document.getElementById("tailor-title").value;
    ui.tailor.company = document.getElementById("tailor-company").value;
    ui.tailor.text = document.getElementById("tailor-text").value;
    if (ui.tailor.text.trim().length < 40) {
      ui.error = "Paste more of the job post so the comparison has something to read.";
      render();
      return;
    }
    ui.tailor.result = analyzeJob(session().profile, ui.tailor.title, ui.tailor.text);
    ui.error = "";
    render();
  }

  function saveTailorJob() {
    const title = (document.getElementById("tailor-title") || {}).value || ui.tailor.title;
    const company = (document.getElementById("tailor-company") || {}).value || ui.tailor.company;
    if (!title.trim() && !company.trim()) {
      ui.error = "Add a job title or a company before saving.";
      render();
      return;
    }
    withUser(function (account) {
      account.profile.jobs.push({
        id: crypto.randomUUID(),
        company: company.trim(),
        role: title.trim(),
        status: "Saved",
        date: new Date().toISOString().slice(0, 10),
        notes: "Saved from the tailor page."
      });
    });
    ui.notice = "Saved to the job tracker.";
    render();
  }

  function addJob() {
    const company = document.getElementById("job-company").value.trim();
    const role = document.getElementById("job-role").value.trim();
    if (!company && !role) {
      ui.error = "Add a company or a role.";
      render();
      return;
    }
    withUser(function (account) {
      account.profile.jobs.push({
        id: crypto.randomUUID(),
        company: company,
        role: role,
        status: "Saved",
        date: new Date().toISOString().slice(0, 10),
        notes: ""
      });
    });
    ui.error = "";
    render();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      ui.notice = "Copied.";
    } catch (e) {
      ui.notice = "Select the resume text and copy it manually.";
    }
    render();
  }

  function onField(event) {
    const target = event.target;
    if (target.dataset && target.dataset.file) {
      if (target.dataset.file === "upload" && target.files[0]) readUpload(target.files[0]);
      if (target.dataset.file === "import" && target.files[0]) readImport(target.files[0]);
      return;
    }
    if (target.dataset && target.dataset.draft) {
      if (target.dataset.draft === "tailor-title") ui.tailor.title = target.value;
      if (target.dataset.draft === "tailor-company") ui.tailor.company = target.value;
      if (target.dataset.draft === "tailor-text") ui.tailor.text = target.value;
      return;
    }
    if (!target.dataset || !target.dataset.field) return;
    const path = target.dataset.field;
    let value = target.type === "checkbox" ? target.checked : target.value;
    if (path.endsWith(".bullets")) value = String(value).split(/\n/);
    const db = load();
    const user = db.users.find(function (item) { return item.id === db.sessionUserId; });
    if (!user) return;
    setPath(user.profile, path, value);
    if (path === "military.branch") {
      const grades = gradesFor(user.profile.military.branch);
      if (grades.indexOf(user.profile.military.payGrade) === -1) user.profile.military.payGrade = "E-5";
    }
    save(db);
    if (path === "military.code") {
      const hint = document.getElementById("code-hint");
      const hit = lookupCode(user.profile.military.branch, value);
      if (hint) {
        hint.textContent = hit
          ? hit.title + ". Civilian title: " + titleFor(hit, user.profile.military.payGrade) + "."
          : (String(value).trim() ? "That code is not in the saved list. Type the duty title yourself." : "Try 25B, IT, 68W, or 1D7X1.");
      }
      return;
    }
    if (target.tagName === "SELECT" || target.type === "checkbox") render();
  }

  function readUpload(file) {
    if (!/\.(txt|md|text)$/i.test(file.name)) {
      ui.error = "This local copy reads .txt files. Open a PDF or Word file and paste the text.";
      render();
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      withUser(function (account) {
        account.profile.uploadText = String(reader.result || "");
        account.profile.uploadName = file.name;
      });
      ui.error = "";
      render();
    };
    reader.readAsText(file);
  }

  function readImport(file) {
    const reader = new FileReader();
    reader.onload = function () {
      try {
        importProfile(JSON.parse(String(reader.result || "")));
      } catch (e) {
        ui.error = "That file is not a DutyLine backup.";
        render();
      }
    };
    reader.readAsText(file);
  }

  function onKey(event) {
    if (event.key !== "Enter") return;
    if (event.target.id === "career-custom") {
      event.preventDefault();
      addCustom("career-custom", "careerFields");
    }
    if (event.target.id === "skill-custom") {
      event.preventDefault();
      addCustom("skill-custom", "skills");
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.body.addEventListener("click", onClick);
    document.body.addEventListener("input", onField);
    document.body.addEventListener("change", onField);
    document.body.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", function () {
      ui.error = "";
      render();
    });
    render();
  });
})();
