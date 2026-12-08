# Studienpipeline

Die Werkzeugübersicht verlinkt auf `studienpipeline/`. Ein Studienlink hat die Form `?entry=NCT06508658`. Für EU-Protokolle ohne NCT-Nummer funktioniert dieselbe Form mit der EU-Prüfnummer, etwa `?entry=EU-2025-522295-91-00`.

## Redaktionelle Pflege

Der aktuelle Bestand liegt in Supabase in `public.study_pipeline_trials`. Das Schema steht in `../supabase/study-pipeline.sql`. Die Website liest die Tabelle mit dem öffentlichen Projektschlüssel. Wenn die Datenbank nicht erreichbar ist, zeigt sie den datierten Bestand aus `studies.json` mit einem Hinweis an.

- Pro Protokoll eine dauerhafte ID verwenden. Weitere Register-IDs, Kohorten, Abstracts und Follow-ups derselben Studie als Quellen anfügen. Bei unabhängigen Studien mit ähnlichem Namen NCT- oder EU-Prüfnummer abgleichen.
- Nach INN, Handelsnamen, Entwicklungscodes, Studienakronym sowie Kombinationen aus Entität, Partner und Therapielinie recherchieren. Für Epcoritamab gehören Tepkinly, Epkinly, GEN3013, DuoBody-CD3×CD20 und EPCORE dazu. Akademische Studiengruppen und CTIS ergänzen PubMed, Kongressprogramme und ClinicalTrials.gov.
- Design, Studienpopulation, experimentelle Arme, Vergleichsarm und primären Endpunkt anhand der Originalquelle zusammenfassen. Rekrutierungsstatus, Ergebnisreife und regulatorische Entscheidungen gesondert pflegen. Bei Widersprüchen die Quellen und die redaktionelle Entscheidung im Eintrag nennen.
- Bei Ergebnissen Kohorte, Nenner, Auswertungszeitpunkt und Vergleich berücksichtigen. Daten aus Studienprotokollen, veröffentlichten Kongressabstracts, Sponsor-Toplines und Vollpublikationen kennzeichnen. Ergebnisse aus einem künftigen Vortrag erst nach tatsächlicher Veröffentlichung aufnehmen.
- Unter `drugs`, `drug_classes` und `manufacturers` die Leitwirkstoffe und deren Gruppen bzw. Entwickler pflegen. `partners` enthält die Wirkstoffe der experimentellen Kombinationen. Vergleichsregime stehen in `regimen` und `design`, der tatsächliche Studiensponsor in `sponsor`.
- Jede zusätzliche Quelle enthält `kind`, `label` und eine HTTPS-`url`. `date` bezeichnet das belegte Veröffentlichungsdatum (Jahr, Jahr-Monat oder ISO-Datum). `note` ergänzt z. B. Kohorte oder Heftdatum. `ash` verlinkt eine vorhandene Beitragsnummer im ASH-2026-Archiv. `registry_date` bezeichnet das Update des Primärregisters. `reviewed_on` dokumentiert die inhaltliche Prüfung.
- Geprüfte Änderungen gezielt je ID einpflegen. Anschließend den vollständigen öffentlichen Tabellenbestand nach `id` sortiert als `studies.json` versionieren und Datensatzanzahl, mindestens einen Studienlink und die Anzeige des neuen Stands überprüfen.
