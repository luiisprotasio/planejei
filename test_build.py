import re
import unittest
from unittest.mock import patch

from build import ROW, build, max_semesters, read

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

    def test_no_report_row_is_lost(self):
        for key, names in REPORTS.items():
            raw = {m[1] for n in names for line in read(n).splitlines() if (m := ROW.match(line))}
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
            ("bcd", "2026"): 15,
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

    def test_deliberate_failure_for_ci_check(self):
        self.fail("deliberate failure to verify red CI")

if __name__ == "__main__":
    unittest.main()
