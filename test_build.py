import copy
import json
import re
import unittest
from unittest.mock import patch

from build import (
    BMC_OFFERED_2025,
    COMPUTING_CORE_VERSION,
    ROW,
    SOURCES,
    SRC,
    build,
    build_computing_core,
    max_semesters,
    min_semesters,
    parse_syllabi,
    parse_version_report,
    read,
)

DATA = build()
REPORTS = {("bcc", "2019"): ["bcc-2019"], ("bsi", "2019"): ["bsi-2019"], ("bcd", "2026"): ["bcd-2026"], ("bec", "2025"): ["bec-2025"],
           ("bmc", "2025"): ["bmc-2025-geral", "bmc-2025-computacao", "bmc-2025-matematica"]}


def pathways():
    for course in DATA["courses"]:
        for version in course["versions"]:
            for pathway in version["pathways"]:
                yield course["id"], version["id"], pathway


class CatalogTest(unittest.TestCase):
    def test_required_hours_match_official_total(self):
        for course, version, pathway in pathways():
            with self.subTest(course=course, version=version, pathway=pathway["id"]):
                official = sum(g["minHours"] for g in pathway["groups"] if g["name"] in ("Obrigatórias", "Estágio Obrigatório"))
                found = sum(DATA["subjects"][c]["hours"] for c, e in pathway["subjects"].items() if e["period"])
                self.assertEqual(found, official)

    def test_semester_hour_limits_match_the_regulations(self):
        found = {(c["id"], v["id"]): (v["minSemesterHours"], v["maxSemesterHours"], v["semesterHoursSource"])
                 for c in DATA["courses"] for v in c["versions"]}
        self.assertEqual(found, {
            ("bcc", "2024"): (210, 480, "reg-bcc"), ("bcc", "2019"): (210, 480, "reg-bcc"),
            ("bsi", "2024"): (210, 480, "reg-bsi"), ("bsi", "2019"): (210, 480, "reg-bsi"),
            ("bcd", "2026"): (210, 360, "bcd-2026"), ("bmc", "2025"): (180, 420, "reg-bmc"),
            ("bec", "2025"): (225, 450, "reg-bec"), ("computacao", "2024"): (180, 480, "reg-tc"),
            ("bcc", "2026"): (210, 480, "reg-bcc"), ("bsi", "2026"): (210, 480, "reg-bsi"),
            ("computacao", "2026"): (180, 480, "reg-tc"),
        })
        for _, _, source in found.values():
            self.assertIn(source, DATA["sources"])

    def test_semester_hour_limits_match_the_curricular_reports(self):
        versions = {(c["id"], v["id"]): v for c in DATA["courses"] for v in c["versions"]}
        limits = lambda key: (versions[key]["minSemesterHours"], versions[key]["maxSemesterHours"])
        row = lambda name, pattern: {tuple(map(int, m.groups())) for m in re.finditer(pattern, read(name), re.M)}
        full = r"^\s*\d\d-\d\d\s+\d+\s+\d+\s+\d+\s+(\d+)\s+(\d+)\b"
        minimum = r"^\s*(?:\d\d-\d\d\s+)?\d+\s+\d+\s+\d+\s+(\d+)\s+-"
        self.assertEqual(row("bcd-2026", full), {limits(("bcd", "2026"))})
        self.assertEqual(row("bec-2025", full), {limits(("bec", "2025"))})
        self.assertEqual(row("bsi-2019", minimum), {(limits(("bsi", "2019"))[0],)})
        for path in ("geral", "computacao", "matematica"):
            self.assertEqual(row(f"bmc-2025-{path}", minimum), {(limits(("bmc", "2025"))[0],)}, path)
        # Exception: the 2019 Computer Science report (2024) says 195 to 360. The course
        # regulation is newer and covers every pathway, so the catalog follows it.
        self.assertEqual(row("bcc-2019", full), {(195, 360)})
        self.assertEqual(limits(("bcc", "2019")), (210, 480))

    def test_internship_and_complementary_exceptions_come_with_the_version(self):
        for course in DATA["courses"]:
            for version in course["versions"]:
                key = (course["id"], version["id"])
                self.assertEqual(version.get("internshipSemesterHours"), 480 if course["id"] == "bec" else None, key)
                exempt = version.get("hoursExemptGroups", [])
                names = {g["name"] for p in version["pathways"] for g in p["groups"] if g["id"] in exempt}
                self.assertEqual(names, {"Atividades Complementares"} if course["id"] == "bmc" else set(), key)

    def test_no_report_row_is_lost(self):
        for key, names in REPORTS.items():
            raw = {m[1] for n in names for line in read(n).splitlines() if (m := ROW.match(line))}
            if key == ("bmc", "2025"):
                raw |= set(BMC_OFFERED_2025)
            found = {c for course, version, p in pathways() if (course, version) == key for c in p["subjects"]}
            self.assertEqual(raw, found, key)

    def test_every_group_reference_exists(self):
        for course, version, pathway in pathways():
            ids = {g["id"] for g in pathway["groups"]}
            self.assertLessEqual({e["group"] for e in pathway["subjects"].values()}, ids, (course, version))

    def test_prerequisites_come_from_an_earlier_period(self):
        for course, version, pathway in pathways():
            subjects = pathway["subjects"]
            for code, entry in subjects.items():
                for p in entry["prerequisites"] or []:
                    if entry["period"] and subjects.get(p, {}).get("period"):
                        self.assertLess(subjects[p]["period"], entry["period"], (course, version, code, p))

    def test_ppc_required_list_matches_transcribed_grade(self):
        for key in ("bcc", "bsi"):
            from build import parse_syllabi
            ppc = {c for c, s in parse_syllabi(f"ppc-{key}").items() if s["required"]}
            grade = {c for course, version, p in pathways() if (course, version) == (key, "2024") for c, e in p["subjects"].items() if e["period"]}
            self.assertEqual(ppc ^ grade, set(), key)

    def test_max_semesters_come_from_the_sources(self):
        expected = {
            ("bsi", "2019"): 15,
            ("bsi", "2024"): 15,
            ("bmc", "2025"): 14,
            ("bec", "2025"): 17,
            ("bcc", "2019"): 17,
            ("bcc", "2024"): 17,
            ("bcc", "2026"): 17,
            ("bsi", "2026"): 15,
            ("computacao", "2026"): None,
            ("bcd", "2026"): 15,
            ("computacao", COMPUTING_CORE_VERSION): None,
        }
        found = {
            (course["id"], version["id"]): version["maxSemesters"]
            for course in DATA["courses"]
            for version in course["versions"]
        }
        self.assertEqual(found, expected)

    def test_max_semesters_rejects_conflicting_sources(self):
        with self.assertRaises(ValueError):
            max_semesters(["bsi-2019", "bmc-2025-geral"])

    def test_max_semesters_rejects_conflicting_pathways(self):
        report = (
            "Quadro de integralização\n"
            "Percurso Mínimo Padrão Máximo Mínima Máxima\n"
            "  01-01    8      10     15     195    360\n"
            "  01-02    8      10     17     195    360\n"
            "Grupos de atividades:\n"
        )
        with patch("build.read", return_value=report):
            with self.assertRaises(ValueError):
                max_semesters(["fake-report"])

    def test_max_semesters_rejects_missing_source(self):
        with self.assertRaises(FileNotFoundError):
            max_semesters(["missing-source"])

    def test_max_semesters_returns_none_when_unpublished(self):
        with patch("build.read", return_value="Projeto sem tempo máximo publicado.\n"):
            self.assertIsNone(max_semesters(["fake-ppc"]))

    def test_min_semesters_come_from_the_sources(self):
        expected = {
            ("bsi", "2019"): 8,
            ("bsi", "2024"): 9,
            ("bmc", "2025"): 6,
            ("bec", "2025"): 10,
            ("bcc", "2019"): 8,
            ("bcc", "2024"): 10,
            ("bcc", "2026"): 10,
            ("bsi", "2026"): 9,
            ("computacao", "2026"): None,
            ("bcd", "2026"): 9,
            ("computacao", COMPUTING_CORE_VERSION): None,
        }
        found = {
            (course["id"], version["id"]): version["minSemesters"]
            for course in DATA["courses"]
            for version in course["versions"]
        }
        self.assertEqual(found, expected)

    def test_min_semesters_reads_both_column_orders(self):
        standard_first = (
            "Padrão             Mínimo            Máximo        Carga horária mínima\n\n"
            "   8                  6                14                 2400\n"
        )
        minimum_first = (
            "Quadro de integralização\n"
            "Percurso Mínimo Padrão Máximo Mínima Máxima\n"
            "  01-01    6       8     14     195    360\n"
            "Grupos de atividades:\n"
        )
        for report in (standard_first, minimum_first):
            with patch("build.read", return_value=report):
                self.assertEqual((min_semesters(["fake-report"]), max_semesters(["fake-report"])), (6, 14))

    def test_min_semesters_rejects_conflicting_sources(self):
        with self.assertRaises(ValueError):
            min_semesters(["bsi-2019", "bmc-2025-geral"])

    def test_min_semesters_returns_none_when_unpublished(self):
        with patch("build.read", return_value="Projeto sem tempo mínimo publicado.\n"):
            self.assertIsNone(min_semesters(["fake-ppc"]))

    def test_ele064_keeps_first_ppc_entry_and_matches_circuitos_i(self):
        subject = DATA["subjects"]["ELE064"]
        self.assertEqual(subject["name"], "Análise de Circuitos Elétricos I")
        self.assertTrue(subject["syllabus"].startswith("Fontes de tensão e corrente dependentes e independentes."))
        self.assertEqual(subject["syllabusSource"], "ppc-bec")

        fake_ppc = (
            "11 Disciplina: Análise de Circuitos Elétricos I\n"
            "Código: ELE064\n"
            "Ementa: Circuitos resistivos.\n"
            "Syllabus: Resistive circuits.\n"
            "17 Disciplina: Análise de Circuitos Elétricos II\n"
            "Código: ELE064\n"
            "Ementa: Circuitos de primeira ordem.\n"
            "Syllabus: First-order circuits.\n"
        )
        with patch("build.read", return_value=fake_ppc):
            parsed = parse_syllabi("fake-ppc")
        self.assertEqual(parsed["ELE064"]["name"], "Análise de Circuitos Elétricos I")
        self.assertEqual(parsed["ELE064"]["syllabus"], "Circuitos resistivos.")

    def test_cad167_drops_copied_syllabus_while_keeping_name_and_cad164(self):
        cad167 = DATA["subjects"]["CAD167"]
        self.assertEqual(cad167["name"], "Administração Financeira")
        self.assertIsNone(cad167["syllabus"])
        self.assertNotIn("syllabusSource", cad167)

        cad164 = DATA["subjects"]["CAD164"]
        self.assertEqual(cad164["name"], "Administração Mercadológica")
        self.assertTrue(cad164["syllabus"].startswith("Marketing: natureza, escopo"))
        self.assertEqual(cad164["syllabusSource"], "ppc-bcc")

    def test_no_unrelated_subjects_share_a_non_variable_syllabus(self):
        by_syllabus = {}
        for code, subject in DATA["subjects"].items():
            syllabus = subject["syllabus"]
            if syllabus and "variável" not in syllabus.lower():
                by_syllabus.setdefault(syllabus, []).append((code, subject["name"]))
        for syllabus, items in by_syllabus.items():
            if len(items) > 1:
                bases = {re.sub(r"\s+[IVX]+$", "", name) for _, name in items}
                self.assertEqual(len(bases), 1, f"Unrelated subjects share syllabus: {items}")

    def test_parse_version_report_does_not_bleed_unmatched_rows_into_previous_subject(self):
        subjects, version_pathways = parse_version_report("bcc-2019")
        self.assertEqual(subjects["FIS155"]["name"], "FÍSICA EXPERIMENTAL BÁSICA - ONDAS E ÓPTICA")
        by_id = {p["id"]: p["subjects"]["FIS155"] for p in version_pathways}
        self.assertEqual(by_id["01-01"], {"group": "5", "period": None, "prerequisites": ["FIS151", "FIS065"]})
        self.assertEqual(by_id["01-02"], {"group": "11", "period": None, "prerequisites": ["FIS151", "FIS065"]})

    def test_computing_core_has_15_required_subjects_and_900_hours(self):
        course = next((c for c in DATA["courses"] if c["id"] == "computacao"), None)
        self.assertIsNotNone(course)
        self.assertEqual(course["name"], "Computação")
        self.assertEqual([v["id"] for v in course["versions"]], ["2024", "2026"])

        version = course["versions"][0]
        self.assertEqual(version["id"], COMPUTING_CORE_VERSION)
        self.assertTrue(version["current"])
        self.assertEqual(version["totalHours"], 900)
        self.assertIsNone(version["maxSemesters"])
        self.assertIsNone(version["minSemesters"])
        self.assertEqual(len(version["pathways"]), 1)

        pathway = version["pathways"][0]
        self.assertEqual(len(pathway["subjects"]), 15)
        self.assertTrue(all(e["period"] in (1, 2, 3) for e in pathway["subjects"].values()))
        total_hours = sum(DATA["subjects"][code]["hours"] for code in pathway["subjects"])
        self.assertEqual(total_hours, 900)
        self.assertEqual(
            pathway["groups"],
            [{"id": "OB", "name": "Obrigatórias", "minHours": 900, "maxHours": 900, "kind": "list"}],
        )

        for ref_id in ("bcc", "bsi"):
            ref_course = next(c for c in DATA["courses"] if c["id"] == ref_id)
            ref_version = next(v for v in ref_course["versions"] if v["id"] == COMPUTING_CORE_VERSION)
            ref_core = {
                code: entry
                for code, entry in ref_version["pathways"][0]["subjects"].items()
                if entry["period"] in (1, 2, 3)
            }
            self.assertEqual(pathway["subjects"], ref_core, ref_id)

    def test_2026_core_matches_the_published_table(self):
        table = {}
        for line in read("ppc-tc-2026").splitlines():
            if m := re.match(r"^([A-Z]{3}[\dX]{3})\*?\s+(.+?)\s{2,}(\d+)\s+(.*?)\s*(\d|OP)$", line):
                table[m[1]] = (m[5], int(m[3]), sorted(re.findall(r"[A-Z]{3}\d{3}", m[4])))
        self.assertEqual(len(table), 25)
        core = {code: (str(e["period"]), DATA["subjects"][code]["hours"], sorted(e["prerequisites"]))
                for code, e in self.version("computacao")["pathways"][0]["subjects"].items()}
        self.assertEqual(core, {code: row for code, row in table.items() if row[0] != "OP"})

        for course in ("bcc", "bsi"):
            for pathway in self.version(course)["pathways"]:
                for code, (_, hours, prerequisites) in table.items():
                    entry = pathway["subjects"].get(code)
                    if entry is None or entry["period"] is None:
                        continue
                    # The Information Systems grade also draws an arrow from DCC216 to DCC024.
                    extra = ["DCC216"] if (course, code) == ("bsi", "DCC024") else []
                    self.assertEqual(sorted(entry["prerequisites"]), sorted(prerequisites + extra), (course, code))
                    self.assertEqual(DATA["subjects"][code]["hours"], hours, code)

    def test_2026_hours_match_the_published_totals(self):
        for course, required, total, electives in (("bcc", 2010, 3210, (1080, 780)), ("bsi", 2130, 3000, (750, 450))):
            version = self.version(course)
            self.assertEqual(version["totalHours"], total)
            for pathway, elective in zip(version["pathways"], electives, strict=True):
                hours = {g["id"]: g["maxHours"] for g in pathway["groups"] if g["id"] in ("OB", "OP", "NG", "NC")}
                self.assertEqual((hours["OB"], hours["OP"]), (required, elective), course)
                self.assertEqual(sum(hours.values()), total, course)
        self.assertRegex(read("ppc-bcc-2026"), r"2010\s+780\s+1080(?s:.*)2010\s+480\s+780")

    def test_2026_electives_keep_every_listed_name(self):
        for course in ("bcc", "bsi"):
            listed = read(f"ppc-{course}-2026").split("Disciplinas Optativas\n", 1)[1].count("○")
            subjects = self.version(course)["pathways"][0]["subjects"]
            self.assertEqual(sum(e["period"] is None for e in subjects.values()), listed, course)
            self.assertNotIn("DCC212", subjects)
            self.assertIn("DCC051", subjects)

    def test_only_the_2026_projects_have_an_unknown_start(self):
        flagged = {(c["id"], v["id"]) for c in DATA["courses"] for v in c["versions"] if v.get("startUnknown")}
        self.assertEqual(flagged, {("bcc", "2026"), ("bsi", "2026"), ("computacao", "2026")})
        self.assertFalse(any(self.version(c)["current"] for c in ("bcc", "bsi", "computacao")))

    @staticmethod
    def version(course_id, version_id="2026"):
        course = next(c for c in DATA["courses"] if c["id"] == course_id)
        return next(v for v in course["versions"] if v["id"] == version_id)

    def test_computing_core_fails_when_bcc_and_bsi_diverge(self):
        base_courses = {c["id"]: c for c in DATA["courses"] if c["id"] in ("bcc", "bsi")}

        # Different prerequisite
        divergent_prereq = copy.deepcopy(base_courses)
        for pathway in divergent_prereq["bsi"]["versions"][0]["pathways"]:
            pathway["subjects"]["DCC219"]["prerequisites"] = []
        with self.assertRaises(ValueError):
            build_computing_core(divergent_prereq, DATA["subjects"])

        # Extra subject in period 3
        divergent_subject = copy.deepcopy(base_courses)
        for pathway in divergent_subject["bsi"]["versions"][0]["pathways"]:
            pathway["subjects"]["DCC206"]["period"] = 3
        with self.assertRaises(ValueError):
            build_computing_core(divergent_subject, DATA["subjects"])

        # Divergent pathways within a course
        divergent_pathway = copy.deepcopy(base_courses)
        divergent_pathway["bcc"]["versions"][0]["pathways"][1]["subjects"]["DCC219"]["prerequisites"] = []
        with self.assertRaises(ValueError):
            build_computing_core(divergent_pathway, DATA["subjects"])

    def test_computing_core_fails_when_total_hours_is_not_900(self):
        base_courses = {c["id"]: c for c in DATA["courses"] if c["id"] in ("bcc", "bsi")}

        wrong_hours = copy.deepcopy(DATA["subjects"])
        wrong_hours["DCC203"]["hours"] = 30
        with self.assertRaises(ValueError):
            build_computing_core(base_courses, wrong_hours)

        missing_hours = copy.deepcopy(DATA["subjects"])
        missing_hours["DCC203"]["hours"] = None
        with self.assertRaises(ValueError):
            build_computing_core(base_courses, missing_hours)


    def test_bmc_includes_offered_subjects_in_general_electives(self):
        expected_groups = {"01-07": "32", "01-05": "27", "01-04": "23"}
        expected_codes = ("DCC082", "DCC083", "DCC084", "DCC089", "DCC097")
        bmc = next(c for c in DATA["courses"] if c["id"] == "bmc")
        version = next(v for v in bmc["versions"] if v["id"] == "2025")
        self.assertIn("offers", version["sources"])
        for pathway in version["pathways"]:
            group_id = expected_groups[pathway["id"]]
            for code in expected_codes:
                self.assertIn(code, pathway["subjects"], (pathway["id"], code))
                entry = pathway["subjects"][code]
                self.assertEqual(entry["group"], group_id, (pathway["id"], code))
                self.assertIsNone(entry["period"], (pathway["id"], code))
                self.assertIsNone(entry["prerequisites"], (pathway["id"], code))

    def test_no_offer_title_is_a_course_list(self):
        import re
        course_list_re = re.compile(r"^[A-Za-z()\-]+(?:\s*/\s*[A-Za-z()\-]+)+$")
        for code, subject in DATA["subjects"].items():
            for term, titles in subject.get("topicTitles", {}).items():
                for title in titles:
                    self.assertIsNone(
                        course_list_re.fullmatch(title),
                        f"{code} {term} has course list as title: {title!r}",
                    )
        dcc030_2025_1 = DATA["subjects"]["DCC030"]["topicTitles"]["2025/1"]
        self.assertNotIn("CC / MC", dcc030_2025_1)

    def test_ppc_extra_electives_and_portuguese_names(self):
        for course_id in ("bcc", "bsi"):
            course = next(c for c in DATA["courses"] if c["id"] == course_id)
            version = next(v for v in course["versions"] if v["id"] == "2024")
            for pathway in version["pathways"]:
                self.assertIn("DCC077", pathway["subjects"], (course_id, pathway["id"]))
                entry = pathway["subjects"]["DCC077"]
                self.assertEqual(entry["group"], "OP", (course_id, pathway["id"]))
                self.assertIsNone(entry["period"], (course_id, pathway["id"]))
                self.assertIsNone(entry["prerequisites"], (course_id, pathway["id"]))
        self.assertEqual(DATA["subjects"]["TGI061"]["name"], "Tópicos em Informação e Cultura D")

    def test_ppc_elective_lists_match_catalog(self):
        import re, unicodedata

        def norm(value):
            value = unicodedata.normalize("NFD", value)
            value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
            return re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()

        known_gaps = {
            "Análise Financeira",
            "Gerência de Comunicação Mercadológica",
            "Gestão Competitividade e Produtividade",
            "Mercado Internacional",
            "Mudança Organizacional",
            "Planejamento e Controle da Produção",
            "Análise de Custos",
            "Desenvolvimento de Recursos Humanos",
            "Gerência de Produtos, Distribuição, Preços",
        }
        # Minor wording differences between the PPC bullet list and the syllabus sheet title.
        allowed_wording = {
            norm("Estruturas de Dados"),
            norm("Introdução a Bancos de Dados"),
            norm("Prática do Desenvolvimento de Software"),
            norm("Divulgação do Conhecimento"),
            norm("Fundamentos de Estatística e Ciência de Dados"),
            norm("Monografia em Sistemas de Informação"),
        }
        for course_id, filename, start_line, end_line in (
            ("bcc", "ppc-bcc.txt", 1680, 1890),
            ("bsi", "ppc-bsi.txt", 1760, 1950),
        ):
            lines = read(filename[:-4]).splitlines()[start_line - 1:end_line]
            listed = [m.group(1).strip() for line in lines if (m := re.search(r"●\s+(.+)$", line))]
            course = next(c for c in DATA["courses"] if c["id"] == course_id)
            version = next(v for v in course["versions"] if v["id"] == "2024")
            catalog_names = {norm(DATA["subjects"][c]["name"]) for c in version["pathways"][0]["subjects"]}
            gaps = {norm(g) for g in known_gaps} if course_id == "bsi" else set()
            missing = [
                item for item in listed
                if norm(item) not in catalog_names and norm(item) not in allowed_wording and norm(item) not in gaps
            ]
            self.assertEqual(missing, [], (course_id, missing))

    def test_general_core_subjects_have_hours_and_a_source(self):
        rows = json.loads((SRC / "general-core.json").read_text())
        codes = [row["code"] for row in rows]
        self.assertEqual(DATA["generalCore"], codes)
        self.assertEqual(len(codes), len(set(codes)))
        for row in rows:
            self.assertRegex(row["code"], r"^[A-Z]{3}\d{3}$")
            self.assertIn(row["source"], SOURCES, row["code"])
            # A curriculum already in the catalog wins; the two must still agree.
            self.assertEqual(DATA["subjects"][row["code"]]["hours"], row["hours"], row["code"])
            self.assertGreater(row["hours"], 0)

    def test_general_core_fills_only_the_hours_that_the_curricula_do_not_have(self):
        self.assertEqual(DATA["subjects"]["LET223"]["hoursSource"], "bcc-2019")
        self.assertEqual(DATA["subjects"]["CAD048"]["hours"], 60)
        self.assertEqual(DATA["subjects"]["CAD048"]["hoursSource"], "face-2026-2")


if __name__ == "__main__":
    unittest.main()
