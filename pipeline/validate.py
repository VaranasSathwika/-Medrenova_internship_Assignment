#!/usr/bin/env python3
"""
Pipeline Validation and Fault Tolerance Unit Test
Verifies that the process.py parser handles corrupt records, missing schemas,
and correctly aggregates batting, bowling, toss, and venue analytics.
"""

import sys
import unittest
from process import process_match_data, aggregate_stats

class TestPipelineFaultTolerance(unittest.TestCase):

    def test_corrupt_missing_info(self):
        """Assert that files missing the 'info' key are skipped gracefully (return None)."""
        corrupt_json = {
            "meta": {"data_version": "1.1.0"},
            "innings": []
        }
        result = process_match_data(corrupt_json, "corrupt_no_info.json")
        self.assertIsNone(result)

    def test_missing_teams(self):
        """Assert that files with missing teams list are skipped gracefully."""
        corrupt_json = {
            "info": {
                "venue": "Wankhede Stadium",
                "dates": ["2021-04-10"]
            }
        }
        result = process_match_data(corrupt_json, "corrupt_no_teams.json")
        self.assertIsNone(result)

    def test_partial_schema_and_malformed_delivery(self):
        """Assert that malformed deliveries or missing fields inside innings are handled without crashing."""
        partially_corrupt_json = {
            "info": {
                "teams": ["Mumbai Indians", "Delhi Capitals"],
                "dates": ["2021-04-15"],
                "season": "2021",
                "venue": "M.Chinnaswamy Stadium",
                "toss": {"winner": "Mumbai Indians", "decision": "bat"},
                "outcome": {"winner": "Mumbai Indians"}
            },
            "innings": [
                {
                    "team": "Mumbai Indians",
                    "overs": [
                        {
                            "over": 0,
                            "deliveries": [
                                # Standard delivery
                                {
                                    "batter": "RG Sharma",
                                    "bowler": "A Mishra",
                                    "runs": {"batter": 4, "extras": 0, "total": 4}
                                },
                                # Corrupt delivery (missing bowler) - should be skipped inside parser
                                {
                                    "batter": "RG Sharma",
                                    "runs": {"batter": 1, "extras": 0, "total": 1}
                                }
                            ]
                        }
                    ]
                }
            ]
        }
        
        # Should process successfully because of try-except block, skipping the corrupt delivery
        result = process_match_data(partially_corrupt_json, "partially_corrupt.json")
        self.assertIsNotNone(result)
        self.assertEqual(result["season"], "2021")
        self.assertEqual(result["venue"], "M Chinnaswamy Stadium") # normalized name!
        
        # Check batsman stats (only the standard delivery should be counted)
        batsman_perf = result["player_performance"]["batsmen"]
        self.assertIn("RG Sharma", batsman_perf)
        self.assertEqual(batsman_perf["RG Sharma"]["runs"], 4)
        self.assertEqual(batsman_perf["RG Sharma"]["balls_faced"], 1)

    def test_bowler_wicket_credits(self):
        """Assert that only bowler-credited wickets are counted towards bowler wickets (excluding run outs, etc.)."""
        mock_match = {
            "info": {
                "teams": ["Chennai Super Kings", "Royal Challengers Bangalore"],
                "dates": ["2021-04-25"],
                "season": "2021",
                "venue": "Wankhede Stadium",
                "toss": {"winner": "Chennai Super Kings", "decision": "bat"},
                "outcome": {"winner": "Chennai Super Kings"}
            },
            "innings": [
                {
                    "team": "Chennai Super Kings",
                    "overs": [
                        {
                            "over": 0,
                            "deliveries": [
                                # Bowled (bowler wicket)
                                {
                                    "batter": "RD Gaikwad",
                                    "bowler": "Mohammed Siraj",
                                    "runs": {"batter": 0, "extras": 0, "total": 0},
                                    "wickets": [{"player_out": "RD Gaikwad", "kind": "bowled"}]
                                },
                                # Run out (NOT bowler wicket)
                                {
                                    "batter": "F du Plessis",
                                    "bowler": "Mohammed Siraj",
                                    "runs": {"batter": 1, "extras": 0, "total": 1},
                                    "wickets": [{"player_out": "F du Plessis", "kind": "run out"}]
                                }
                            ]
                        }
                    ]
                }
            ]
        }
        
        result = process_match_data(mock_match, "bowler_test.json")
        self.assertIsNotNone(result)
        
        bowlers = result["player_performance"]["bowlers"]
        self.assertIn("Mohammed Siraj", bowlers)
        # Should only have 1 wicket (bowled), not the run out
        self.assertEqual(bowlers["Mohammed Siraj"]["wickets"], 1)
        self.assertEqual(bowlers["Mohammed Siraj"]["runs_conceded"], 1)

    def test_aggregations_and_rates(self):
        """Assert that aggregate_stats calculates correct averages, strike rates, and win rates."""
        mock_parsed_matches = [
            {
                "season": "2021",
                "venue": "Wankhede Stadium",
                "teams": ["Team A", "Team B"],
                "toss_winner": "Team A",
                "toss_decision": "bat",
                "winner": "Team A",
                "result_type": None,
                "batting_first_team": "Team A",
                "batting_second_team": "Team B",
                "player_performance": {
                    "batsmen": {
                        "Batsman X": {"runs": 50, "balls_faced": 25, "fours": 4, "sixes": 2, "out": True}
                    },
                    "bowlers": {
                        "Bowler Y": {"runs_conceded": 24, "legal_balls": 12, "wickets": 2}
                    }
                },
                "innings_scores": [150, 120]
            }
        ]
        
        agg = aggregate_stats(mock_parsed_matches)
        
        # 1. Team stats check
        self.assertIn("Team A", agg["teams"]["2021"])
        self.assertEqual(agg["teams"]["2021"]["Team A"]["played"], 1)
        self.assertEqual(agg["teams"]["2021"]["Team A"]["won"], 1)
        self.assertEqual(agg["teams"]["2021"]["Team A"]["win_rate"], 100.0)
        
        # 2. Batsman stats check
        batsman = agg["batting"]["2021"][0]
        self.assertEqual(batsman["name"], "Batsman X")
        self.assertEqual(batsman["runs"], 50)
        self.assertEqual(batsman["sr"], 200.0) # (50/25)*100
        self.assertEqual(batsman["avg"], 50.0) # 50 / 1
        
        # 3. Bowler stats check
        bowler = agg["bowling"]["2021"][0]
        self.assertEqual(bowler["name"], "Bowler Y")
        self.assertEqual(bowler["wickets"], 2)
        self.assertEqual(bowler["overs"], 2.0) # 12 legal balls = 2.0 overs
        self.assertEqual(bowler["econ"], 12.0) # 24 / 2.0 overs
        self.assertEqual(bowler["avg"], 12.0) # 24 / 2 wickets
        
        # 4. Toss stats check
        toss_overall = agg["toss"]["Overall"]
        self.assertEqual(toss_overall["tosses"], 1)
        self.assertEqual(toss_overall["toss_winner_won"], 1)
        self.assertEqual(toss_overall["decision_bat"], 1)
        self.assertEqual(toss_overall["bat_first_won"], 1)
        
        # 5. Venue stats check
        venue = agg["venues"]["Wankhede Stadium"]
        self.assertEqual(venue["matches"], 1)
        self.assertEqual(venue["avg_1st_runs"], 150.0)
        self.assertEqual(venue["highest_score"], 150)

if __name__ == "__main__":
    unittest.main()
