"""Builds data/catalog.json from the texts in sources/ (pdftotext -layout). Run: python3 build.py"""
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "sources"
DCC = "https://dcc.ufmg.br/wp-content/uploads/"
PPC = "https://www.ufmg.br/prograd/arquivos/cursos/projeto/"
PPC_2026 = "https://www.ufmg.br/prograd/wp-content/uploads/2026/11/"
MATCOMP = "https://www.matcomp.dcc.ufmg.br/grade/"
SOURCES = {
    "bcd-2026": DCC + "BCD-versao-V2026-1-1.pdf",
    "bec-2025": "https://cegrad.eng.ufmg.br/cegrad/storage/versao_curricular_eng_computacao.pdf",
    "bcc-2019": DCC + "versao_curricular_bcc_20241208.pdf",
    "bsi-2019": DCC + "versao_curricular_bsi_20250102.pdf",
    "bmc-2025-geral": MATCOMP + "grade-geral.pdf",
    "bmc-2025-computacao": MATCOMP + "grade-computacao.pdf",
    "bmc-2025-matematica": MATCOMP + "grade-matematica.pdf",
    "ppc-bcc": PPC + "PPCCienciaComp.pdf",
    "ppc-bsi": PPC + "PPCSistInformacao.pdf",
    "ppc-bec": PPC + "PPCEngenhariaComp",
    "grade-bcc": DCC + "Grade-de-disciplinas-obrigatorias-do-BCC.png",
    "grade-bsi": DCC + "Grade-BSI-2025-Percurso-I.png",
    "offers": "https://dcc.ufmg.br/horario-de-aulas/",
    "reg-bcc": "https://www.ufmg.br/drca/wp-content/uploads/2026/04/CIENCIA-DA-COMPUTACAO.pdf",
    "reg-bsi": "https://www.ufmg.br/drca/wp-content/uploads/2026/04/SISTEMAS-DE-INFORMACAO.pdf",
    "reg-bmc": "https://www.icex.ufmg.br/icex_novo/wp-content/uploads/2025/01/Regulamento-MATCOMP-2024.pdf",
    "reg-bec": "https://www.ufmg.br/prograd/arquivos/cursos/projeto/RegEngenhariaComp",
    "reg-tc": "https://www.ufmg.br/prograd/wp-content/uploads/2026/11/Regulamento_EFTCC.pdf",
    # Published in October 2026; only the parts used here are in sources/.
    "ppc-bcc-2026": PPC_2026 + "PPC_BCC26.pdf",
    "ppc-bsi-2026": PPC_2026 + "PPC_BSI26.pdf",
    "ppc-tc-2026": PPC_2026 + "PPC_EFTCC.pdf",
    # Subjects for the general core (sources/general-core.json)
    "ft-2026-2": "https://www.ufmg.br/prograd/arquivos/FT/20262/QuadroOfertaFT",
    "face-2026-2": "https://face.ufmg.br/noticias/todas-as-noticias/1232-oferta-de-disciplinas-dos-cursos-de-gradua%C3%A7%C3%A3o-para-o-2%C2%BA-semestre-de-2026.html",
    "ppc-soc": PPC + "PPCLicCienciasSoc.pdf",
    "letras-2022": "https://grad.letras.ufmg.br/arquivos/_D20212%20BACHARELADO%20EM%20ESTUDOS%20LITER%C3%81RIOS%20FORMA%C3%87%C3%83O%20LIVRE.pdf",
    "letras-uni001": "https://grad.letras.ufmg.br/arquivos/UNI001%20SEI.pdf",
    "fil028-2024-1": "https://www.fafich.ufmg.br/cich/wp-content/uploads/2025/04/FIL028-Introducao-a-Filosofia-Etica-2024-1-turma-TN-profa.-Fernanda-Belo-Gontijo.pdf",
    "eeffto": "https://www.eeffto.ufmg.br/eeffto/institucional/departamento/2/disciplinas",
    "eeffto-2": "https://www.eeffto.ufmg.br/eeffto/institucional/departamento/2/disciplinas/lista/2",
}
# Hours per semester (1 credit = 15 h), copied by hand from each course regulation and
# valid for all its curricula. No regulation was found for Data Science: the values come
# from its 2026 curricular version report.
HOUR_LIMITS = {
    "bcc": (210, 480, "reg-bcc", {}),  # art. 20
    "bsi": (210, 480, "reg-bsi", {}),  # art. 20
    "bcd": (210, 360, "bcd-2026", {}),
    # art. 11 § 1º: complementary activities (group 9) are outside both limits
    "bmc": (180, 420, "reg-bmc", {"hoursExemptGroups": ["9"]}),
    # art. 34, sole paragraph: 32 credits in the semester with the supervised internship
    "bec": (225, 450, "reg-bec", {"internshipSemesterHours": 480}),
    "computacao": (180, 480, "reg-tc", {}),  # art. 7º
}
CODE = r"[A-Z]{3}\d{3}"
ROW = re.compile(rf"^\s*(?:DIG|PGG|PJG|EVG|ETG) - ({CODE}) - (.+?)\s{{2,}}(\d.*)$")
NOISE = re.compile(r"RELATÓRIO DE|Pró-reitoria|Página \d+ de")
PERIOD = re.compile(r"^\s*(\d+)º PERÍODO")


def read(name):
    return (SRC / f"{name}.txt").read_text().replace("\f", "\n")


def extract_semesters(text: str) -> tuple[set[int], set[int]]:
    """Every minimum and maximum number of semesters that a source states. The reports order the columns differently."""
    text = unicodedata.normalize("NFC", text)
    minimums: set[int] = set()
    maximums: set[int] = set()
    if "Quadro de integralização" in text:
        section = text.split("Quadro de integralização", 1)[1].split("Grupos de atividades", 1)[0]
        in_rows = False
        for line in section.splitlines():
            if re.search(r"\bMínimo\s+Padrão\s+Máximo\b", line):
                in_rows = True
            elif NOISE.search(line):
                in_rows = False
            elif in_rows and (m := re.match(r"^\s*(?:01-\d\d\s+)?(\d+)\s+(\d+)\s+(\d+)\b", line)):
                minimums.add(int(m[1]))
                maximums.add(int(m[3]))
    for m in re.finditer(r"Padrão\s+Mínimo\s+Máximo[^\n]*\n+\s*\d+\s+(\d+)\s+(\d+)", text):
        minimums.add(int(m[1]))
        maximums.add(int(m[2]))
    for found, pattern in (
        (minimums, r"Mínimo:\s*(\d+)"),
        (maximums, r"Tempo máximo de integralização:\s*(\d+)"),
        (maximums, r"Máximo:\s*(\d+)"),
    ):
        found.update(int(m[1]) for m in re.finditer(pattern, text))
    return minimums, maximums


def only_value(field: str, sources: list[str], values: list[set[int]]) -> int | None:
    found = set().union(*values)
    if len(found) > 1:
        raise ValueError(f"Conflicting {field} in {sources}: {sorted(found)}")
    return next(iter(found), None)


def min_semesters(sources: list[str]) -> int | None:
    return only_value("minSemesters", sources, [extract_semesters(read(name))[0] for name in sources])


def max_semesters(sources: list[str]) -> int | None:
    return only_value("maxSemesters", sources, [extract_semesters(read(name))[1] for name in sources])


def semester_hours(course):
    minimum, maximum, source, exceptions = HOUR_LIMITS[course]
    return {"minSemesterHours": minimum, "maxSemesterHours": maximum, "semesterHoursSource": source, **exceptions}


def codes(text):
    return re.findall(rf"\b{CODE}\b", text)


def parse_version_report(name):
    """SIGA 'versão curricular': one line per pathway under each subject."""
    text = read(name)
    pathways = {i: {"id": i, "name": n.strip(" -"), "groups": [], "subjects": {}}
                for i, n in re.findall(r"^\s+(01-\d\d)\s+---(.+)$", text, re.M)}
    subjects, period, current, entry = {}, None, None, None
    body, groups = text.split("Grupos de atividades", 1)
    for line in body.splitlines():
        if NOISE.search(line):
            entry = None
            continue
        if m := PERIOD.match(line):
            period, current, entry = int(m[1]), None, None
            continue
        if "SEM PERÍODO SUGERIDO" in line:
            period, current, entry = None, None, None
            continue
        if m := ROW.match(line):
            code, title, rest = m.groups()
            numbers = [int(n) for n in re.split(r"\s+01-\d\d\b", rest)[0].split() if n.isdigit()]
            current = code
            subjects[code] = {"name": title, "hours": numbers[-3]}
        elif re.match(rf"^\s*\S+\s+-\s+{CODE}\s+-", line):
            current, entry = None, None
        if current and (m := re.search(r"\b(01-\d\d)\s+(?:-\s+|\d+\s+)?(\d+)\s+(OB|OP|EC)\s+(OB|OP|EC)\s+(.+)$", line)):
            pathway, group, _, _, prerequisites = m.groups()
            entry = {"group": group, "period": period, "prerequisites": codes(prerequisites)}
            pathways[pathway]["subjects"][current] = entry
            head = line[:m.start()].strip()
            if head and not ROW.match(line):
                subjects[current]["name"] += " " + head
        elif entry and re.fullmatch(rf"\s*{CODE}(?:,\s*{CODE})*,?\s*", line):
            entry["prerequisites"] += codes(line)
    last = None
    for line in groups.splitlines():
        if m := re.match(r"^\s+(\d+)\s{3,}(\S.*?)\s{3,}(01-\d\d)\s+(OB|OP)\s+(?:OB|OP|EC)\s+(?:Sim|Não)\s.*?(\d+)\s+(\d+)\s+\S+\s+\S+\s*$", line):
            last = {"id": m[1], "name": m[2], "minHours": int(m[5]), "maxHours": int(m[6])}
            add_group(pathways[m[3]], last)
        elif last and (m := re.match(r"^\s+(01-\d\d)\s+(OB|OP)\s*$", line)):
            add_group(pathways[m[1]], last)
    return subjects, list(pathways.values())


def add_group(pathway, group):
    if all(g["id"] != group["id"] for g in pathway["groups"]):
        pathway["groups"].append(dict(group))


def parse_pathway_report(name):
    """SIGA 'percurso curricular': a single pathway per document."""
    text = read(name)
    pathway = {"id": re.search(r"Identificador:\s+(\S+)", text)[1],
               "name": re.search(r"^Nome:\s+(.+?)\s*$", text, re.M)[1], "groups": [], "subjects": {}}
    subjects, period = {}, None
    body, groups = re.split(r"^Grupos de atividades", text, maxsplit=1, flags=re.M)
    lines = body.splitlines()
    for i, line in enumerate(lines):
        if m := PERIOD.match(line):
            period = int(m[1])
        elif "optativas no percurso" in line:
            period = None
        elif m := ROW.match(line):
            code, title, rest = m.groups()
            fields = rest.split()
            group = re.search(r"\s[NS]\s+(\d+)\s+(?:OB|OP)\s+(.+)$", rest)
            if group:
                group_id, prerequisites = group.groups()
            else:  # wrapped title: group and prerequisites are on the next line, rest of the title after it
                group_id, prerequisites = re.match(r"\s*(\d+)\s+(.+)", lines[i + 1]).groups()
                title += " " + lines[i + 2].strip()
            subjects[code] = {"name": title, "hours": int(fields[3])}
            pathway["subjects"][code] = {"group": group_id, "period": period, "prerequisites": codes(prerequisites)}
    for m in re.finditer(r"^\s+(\d+)\s{3,}(\S.*?)\s{3,}(?:OB|OP)\s+(?:OB|OP)\s+(?:Sim|Não)\s.*?(\d+|-)\s+(\d+)\s+-\s+-\s*$", groups, re.M):
        add_group(pathway, {"id": m[1], "name": m[2], "minHours": 0 if m[3] == "-" else int(m[3]), "maxHours": int(m[4])})
    return subjects, [pathway]


# Official PPCs (ppc-bcc, ppc-bsi) repeat CAD164's marketing syllabus under CAD167.
INVALID_SYLLABI = {"CAD167"}


def parse_syllabi(name):
    found = {}
    # The "Obrigatória: sim/não" field contradicts the PPC's own lists, so the section decides
    required = True
    for block in re.split(r"^\s*(?:\d+\s+)?Disciplina:", read(name), flags=re.M)[1:]:
        code = re.search(rf"Código:\s*([A-Z]{{3}})\s?(\d{{3}})\b", block)
        text = re.search(r"Ementa:(.*?)\n\s*(?:Program|Syllabus|Obrigatória|Bibliografia)[^\n]*:", block, re.S)
        section_ends = re.search(r"^\s*Disciplinas Optativas", block, re.M)
        if not code or not text:
            required = required and not section_ends
            continue
        cid = code[1] + code[2]
        # Keep the first entry so a typo repeating an earlier code (e.g. ELE064 in ppc-bec) does not overwrite it.
        if cid not in found:
            found[cid] = {
                "name": " ".join(re.split(r"\n\s*(?:Course|Código):", block)[0].split()),
                "syllabus": None if cid in INVALID_SYLLABI else " ".join(text[1].split()),
                "required": required}
        required = required and not section_ends
    return found


def optional_group(name):
    """Subgroups as described in the BCC/BSI PPC, which names activity types instead of codes."""
    name = name.lower()
    if name.startswith("formação avançada"):
        return "G5"
    if "atividade de extensão" in name or "atividades de extensão" in name:
        return "G8"
    if re.match(r"(estágio|iniciação científica|participação em empresa|monitoria|participação em eventos|representação|cursos? de capacitação|empreendedorismo$)", name):
        return "G1"
    return "OP"


def classify_groups(pathway):
    """list = has subjects; free = open choice; container = sums other groups (do not add twice)."""
    used = {e["group"] for e in pathway["subjects"].values()}
    for group in pathway["groups"]:
        free = re.search(r"Núcleo Geral|Complementar$|Formação Complementar|Formação Livre", group["name"])
        group["kind"] = "list" if group["id"] in used else "free" if free else "container"


def grade_rows(*keys):
    """Later lists win: Information Systems 2026 moves two subjects of the common core."""
    grades = json.loads((SRC / "manual-grades.json").read_text())
    return list({row[0]: row for key in keys for row in grades[key]}.values())


def plain(name):
    name = "".join(c for c in unicodedata.normalize("NFD", name.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", name).strip()


def electives_2026(key, syllabi):
    """The 2026 PPCs list the electives by name only: the codes come from the 2024 sheets of the same course."""
    known = {plain(PORTUGUESE_NAMES.get(code, s["name"])): code for code, s in syllabi.items()}
    known |= {plain(name): code for name, code in ELECTIVE_CODES_2026.items()}
    names = re.findall(r"^\s*○\s*(.+?)\s*$", read(f"ppc-{key}-2026").split("Disciplinas Optativas\n", 1)[1], re.M)
    if unknown := [name for name in names if plain(name) not in known]:
        raise ValueError(f"Electives without a code in {key} 2026: {unknown}")
    return {known[plain(name)]: name for name in names}


def build_from_ppc(rows, electives, specific_optional):
    """BCC/BSI 2024 and 2026: required subjects from the grade image, optional list (code: name) from the PPC."""
    subjects = {code: {"name": name, "hours": None} for code, name in electives.items()}
    entries = {}
    for code, period, hours, prerequisites in rows:
        subjects.setdefault(code, {"name": NEW_SUBJECTS_2026.get(code, code)})["hours"] = hours
        entries[code] = {"group": "OB", "period": period, "prerequisites": prerequisites}
    for code, name in electives.items():
        # null = unknown: the PPC does not publish prerequisites of optional subjects
        entries.setdefault(code, {"group": optional_group(name), "period": None, "prerequisites": None})
    required = sum(r[2] for r in rows)
    pathways = []
    for pid, title, complementary, optional in specific_optional:
        groups = [{"id": "OB", "name": "Obrigatórias", "minHours": required, "maxHours": required},
                  {"id": "OP", "name": "Optativas", "minHours": optional[0], "maxHours": optional[1]},
                  {"id": "NG", "name": "Núcleo Geral", "minHours": 120, "maxHours": 120}]
        if complementary:
            groups.append({"id": "NC", "name": "Núcleo Complementar", "minHours": 300, "maxHours": 300})
        groups += [{"id": i, "name": n, "minHours": 0, "maxHours": h} for i, n, h in optional[2]]
        pathways.append({"id": pid, "name": title, "groups": groups, "subjects": json.loads(json.dumps(entries))})
    return subjects, pathways


def parse_offers():
    offers = {}
    for path in sorted(SRC.glob("offer-*.txt")):
        term = path.stem[6:].replace("-", "/")
        text = re.sub(r"\n(?!\s*[A-Z]{3}\s?\d{3})", " ", path.read_text())
        for line in text.splitlines():
            cells = [c.strip() for c in line.split("|")]
            m = re.match(r"^([A-Z]{3})\s?(\d{3}(?:\s?/\s?\d{3})*)", cells[0])
            if not m or len(cells) < 3:
                continue
            # some terms have a class/course column ("TW", "CC/SI/MC") before the title
            title = cells[2] if len(cells[1]) <= 5 or re.fullmatch(r"[A-Za-z()\-]+(?:\s*/\s*[A-Za-z()\-]+)+", cells[1]) else cells[1]
            for number in re.findall(r"\d{3}", m[2]):
                offers.setdefault(m[1] + number, {}).setdefault(term, set()).add(" ".join(title.split()))
    return {c: {t: sorted(n) for t, n in terms.items()} for c, terms in offers.items()}


TOPIC_CODES = {"DCC030", "DCC049", "DCC068", "DCC069", "DCC070", "DCC071"}
COMPUTING_CORE_VERSION = "2024"
COMPUTING_CORE_PERIODS = (1, 2, 3)
COMPUTING_CORE_HOURS = 900
# Offered to MC in sources/offer-2025-1.txt ("CC / MC / SI") but missing from the May 2025 PDFs.
BMC_OFFERED_2025 = ("DCC082", "DCC083", "DCC084", "DCC089", "DCC097")
BMC_GENERAL_ELECTIVES_GROUP = {"01-07": "32", "01-05": "27", "01-04": "23"}
# Listed in the CC/SI 2024 PPCs without a syllabus sheet.
PPC_EXTRA_ELECTIVES = {"bcc": ("DCC077",), "bsi": ("DCC077",)}
# Electives of the 2026 PPCs whose name is not the one in the 2024 sheets.
ELECTIVE_CODES_2026 = {
    "Introdução à Computação Visual": "DCC077",
    "Prática do Desenvolvimento de Software": "DCC085",
    "Divulgação do Conhecimento": "ICE164",
    "Introdução à Ciência dos Dados": "DCC051",  # ppc-tc-2026; it was DCC212 until 2024
}
# The PPCs print this code: the subject has no definitive one yet.
NEW_SUBJECTS_2026 = {"DCCXXX": "Orientação Profissional e de Carreira"}
COMPUTING_CORE_HOURS_2026 = 870
# Published curricula that do not say from when, or for whom, they are valid.
START_UNKNOWN = {"ppc-bcc-2026", "ppc-bsi-2026"}
# Portuguese name from the PPC elective list where the syllabus sheet only has English.
PORTUGUESE_NAMES = {"TGI061": "Tópicos em Informação e Cultura D"}


def core_entries(version, catalog):
    """Required subjects of periods 1 to 3 in a course version, verified identical across its pathways."""
    if not version["pathways"]:
        raise ValueError(f"Version {version['id']} has no pathways")
    extracted = None
    for pathway in version["pathways"]:
        entries = {
            code: {
                "group": entry["group"],
                "period": entry["period"],
                "prerequisites": list(entry["prerequisites"]) if entry["prerequisites"] is not None else None,
            }
            for code, entry in pathway["subjects"].items()
            if entry["period"] in COMPUTING_CORE_PERIODS
        }
        if extracted is None:
            extracted = entries
        elif entries != extracted:
            raise ValueError(f"Pathways diverge in periods 1-3 for version {version['id']}")
    for code, entry in extracted.items():
        if entry["group"] != "OB":
            raise ValueError(f"Unexpected group {entry['group']!r} for computing core subject {code}")
        if code not in catalog or catalog[code]["hours"] is None:
            raise ValueError(f"Missing hours for computing core subject {code}")
    return extracted


def build_computing_core(courses, catalog, version_id=COMPUTING_CORE_VERSION, expected_hours=COMPUTING_CORE_HOURS):
    """Derives the 'computacao' course from BCC and BSI periods 1-3; fails on any divergence or wrong total hours."""
    by_course = {}
    sources = []
    for cid in ("bcc", "bsi"):
        course = courses.get(cid)
        if not course:
            raise ValueError(f"Missing course {cid} for computing core")
        version = next((v for v in course["versions"] if v["id"] == version_id), None)
        if not version:
            raise ValueError(f"Missing version {version_id} in {cid} for computing core")
        by_course[cid] = core_entries(version, catalog)
        for source in version["sources"]:
            if source not in sources:
                sources.append(source)

    if by_course["bcc"] != by_course["bsi"]:
        raise ValueError(f"BCC and BSI diverge in periods 1-3 for version {version_id}")

    entries = by_course["bcc"]
    total_hours = sum(catalog[code]["hours"] for code in entries)
    if total_hours != expected_hours:
        raise ValueError(f"Computing core total hours is {total_hours}, expected {expected_hours}")

    return {
        "id": "computacao",
        "name": "Computação",
        "versions": [computing_core_version(version_id, True, total_hours, sources, entries)],
    }


def computing_core_version(version_id, current, total_hours, sources, entries):
    pathway = {
        "id": "01",
        "name": "Tronco comum",
        "groups": [{"id": "OB", "name": "Obrigatórias", "minHours": total_hours, "maxHours": total_hours}],
        "subjects": entries,
    }
    classify_groups(pathway)
    return {
        "id": version_id,
        "current": current,
        "totalHours": total_hours,
        "minSemesters": None,
        "maxSemesters": None,
        **semester_hours("computacao"),
        "sources": sources,
        "pathways": [pathway],
    }


def build_computing_core_2026(courses, catalog):
    """The 2026 core has its own table. Computer Science follows it; Information Systems swaps the period of two subjects."""
    entries = {code: {"group": "OB", "period": period, "prerequisites": prerequisites}
               for code, period, _, prerequisites in grade_rows("common2026")}
    total_hours = sum(catalog[code]["hours"] for code in entries)
    if total_hours != COMPUTING_CORE_HOURS_2026:
        raise ValueError(f"2026 computing core total hours is {total_hours}, expected {COMPUTING_CORE_HOURS_2026}")
    for cid in ("bcc", "bsi"):
        version = next(v for v in courses[cid]["versions"] if v["id"] == "2026")
        if core_entries(version, catalog).keys() != entries.keys():
            raise ValueError(f"{cid} 2026 and the 2026 computing core have different subjects")
    return computing_core_version("2026", False, total_hours, ["ppc-tc-2026"], entries) | {"startUnknown": True}


def build():
    syllabi = {k: parse_syllabi(f"ppc-{k}") for k in ("bcc", "bsi", "bec")}
    extra_bcc = [("G1", "Atividades Complementares", 240), ("G5", "Núcleo Avançado", 300), ("G8", "Complementares de Extensão", 120)]
    extra_bsi = [("G1", "Atividades Complementares", 180), ("G5", "Núcleo Avançado", 240), ("G8", "Complementares de Extensão", 120)]
    bmc = [parse_pathway_report(f"bmc-2025-{p}") for p in ("geral", "computacao", "matematica")]
    for _, pathways in bmc:
        for pathway in pathways:
            group_id = BMC_GENERAL_ELECTIVES_GROUP[pathway["id"]]
            for code in BMC_OFFERED_2025:
                pathway["subjects"].setdefault(code, {"group": group_id, "period": None, "prerequisites": None})
    electives_2024 = {key: {code: s["name"] for code, s in syllabi[key].items()} | {code: code for code in PPC_EXTRA_ELECTIVES[key]}
                      for key in PPC_EXTRA_ELECTIVES}
    # course, name, version, current, total hours, sources, (subjects, pathways)
    versions = [
        ("bcc", "Ciência da Computação", "2024", True, 3210, ["ppc-bcc", "grade-bcc"], build_from_ppc(grade_rows("common", "bcc"), electives_2024["bcc"], [
            ("01", "Núcleo Geral e Avançado", False, (810, 1110, extra_bcc)),
            ("02", "Núcleo Geral, Complementar e Avançado", True, (510, 810, extra_bcc))])),
        ("bcc", "Ciência da Computação", "2019", False, 3240, ["bcc-2019"], parse_version_report("bcc-2019")),
        ("bsi", "Sistemas de Informação", "2024", True, 3000, ["ppc-bsi", "grade-bsi"], build_from_ppc(grade_rows("common", "bsi"), electives_2024["bsi"], [
            ("01", "Núcleo Geral e Avançado", False, (780, 780, extra_bsi)),
            ("02", "Núcleo Geral, Complementar e Avançado", True, (480, 480, extra_bsi))])),
        ("bsi", "Sistemas de Informação", "2019", False, 3000, ["bsi-2019"], parse_pathway_report("bsi-2019")),
        ("bcd", "Ciência de Dados", "2026", True, 3000, ["bcd-2026"], parse_version_report("bcd-2026")),
        ("bmc", "Matemática Computacional", "2025", True, 2400, [f"bmc-2025-{p}" for p in ("geral", "computacao", "matematica")],
         ({c: s for subjects, _ in bmc for c, s in subjects.items()}, [p for _, ps in bmc for p in ps])),
        ("bec", "Engenharia de Computação", "2025", True, 3600, ["bec-2025"], parse_version_report("bec-2025")),
        ("bcc", "Ciência da Computação", "2026", False, 3210, ["ppc-bcc-2026"], build_from_ppc(
            grade_rows("common2026", "bcc2026"), electives_2026("bcc", syllabi["bcc"]), [
                ("01", "Núcleo Geral e Avançado", False, (780, 1080, extra_bcc)),
                ("02", "Núcleo Geral, Complementar e Avançado", True, (480, 780, extra_bcc))])),
        ("bsi", "Sistemas de Informação", "2026", False, 3000, ["ppc-bsi-2026"], build_from_ppc(
            grade_rows("common2026", "bsi2026"), electives_2026("bsi", syllabi["bsi"]), [
                ("01", "Núcleo Geral e Avançado", False, (750, 750, extra_bsi)),
                ("02", "Núcleo Geral, Complementar e Avançado", True, (450, 450, extra_bsi))])),
    ]
    offers = parse_offers()
    catalog, courses = {}, {}
    # SIGA reports first: official hours win over subjects known only from a PPC
    for _, _, _, _, _, sources, (subjects, _) in sorted(versions, key=lambda v: v[5][0].startswith("ppc")):
        for code, subject in subjects.items():
            item = catalog.setdefault(code, {"code": code, "name": subject["name"], "hours": None, "hoursSource": None})
            if item["hours"] is None and subject["hours"] is not None:
                item["hours"], item["hoursSource"] = subject["hours"], sources[-1]
    for key, found in syllabi.items():
        for code, s in found.items():
            if code not in catalog:
                continue
            if "syllabusSource" not in catalog[code] and s["syllabus"] is not None:
                catalog[code] |= {"name": s["name"], "syllabus": s["syllabus"], "syllabusSource": f"ppc-{key}"}
            elif catalog[code]["name"] == catalog[code]["name"].upper():
                catalog[code]["name"] = s["name"]
    for code, pt_name in PORTUGUESE_NAMES.items():
        if code in catalog:
            catalog[code]["name"] = pt_name
    general_core = json.loads((SRC / "general-core.json").read_text())
    for row in general_core:
        code = row["code"]
        item = catalog.setdefault(code, {"code": code, "name": row["name"], "hours": None, "hoursSource": None})
        if item["hours"] is None:
            item["hours"], item["hoursSource"] = row["hours"], row["source"]
    for code, item in catalog.items():
        item.setdefault("syllabus", None)
        item["isTopic"] = code in TOPIC_CODES
        item["offers"] = sorted(offers.get(code, {}))
        if item["isTopic"]:
            item["topicTitles"] = offers.get(code, {})
    hints = {}
    for _, _, _, _, _, sources, (_, pathways) in versions:
        for code, entry in ((c, e) for p in pathways for c, e in p["subjects"].items() if e["prerequisites"]):
            hints.setdefault(code, {"prerequisites": entry["prerequisites"], "source": sources[0]})
    for key, name, version, current, total, sources, (_, pathways) in versions:
        for pathway in pathways:
            classify_groups(pathway)
            for code, entry in pathway["subjects"].items():
                if entry["prerequisites"] is None and code in hints:
                    entry["prerequisitesHint"] = hints[code]
        course = courses.setdefault(key, {"id": key, "name": name, "versions": []})
        version_sources = [*sources, "offers"] if key == "bmc" and version == "2025" else sources
        text_sources = [s for s in sources if not SOURCES[s].endswith(".png")]
        if current and key in syllabi and f"ppc-{key}" not in text_sources:
            text_sources.append(f"ppc-{key}")
        course["versions"].append({
            "id": version,
            "current": current,
            "totalHours": total,
            "minSemesters": min_semesters(text_sources),
            "maxSemesters": max_semesters(text_sources),
            **semester_hours(key),
            "sources": version_sources,
            "pathways": pathways,
        } | ({"startUnknown": True} if version_sources[0] in START_UNKNOWN else {}))
    courses["computacao"] = build_computing_core(courses, catalog)
    courses["computacao"]["versions"].append(build_computing_core_2026(courses, catalog))
    return {"sources": SOURCES, "offerTerms": sorted({t for o in offers.values() for t in o}),
            "courses": list(courses.values()), "generalCore": [row["code"] for row in general_core],
            "subjects": dict(sorted(catalog.items()))}


if __name__ == "__main__":
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data/catalog.json").write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n")
