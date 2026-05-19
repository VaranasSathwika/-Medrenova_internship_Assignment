#!/usr/bin/env python3
"""
IPL Analytics Data Pipeline
Downloads, cleans, processes, and aggregates ball-by-ball IPL match JSON files from Cricsheet.
Guarantees robust fault tolerance: handles corrupt/imperfect records and skips invalid matches.
"""

import os
import sys
import json
import zipfile
import urllib.request
import traceback
from datetime import datetime

# Configuration
DATASET_URL = "https://cricsheet.org/downloads/ipl_json.zip"
ZIP_FILE_PATH = "pipeline/ipl_json.zip"
OUTPUT_JSON_PATH = "dashboard/src/data/ipl_data.json"

def download_dataset():
    """Downloads the IPL JSON dataset from Cricsheet if it doesn't exist."""
    os.makedirs(os.path.dirname(ZIP_FILE_PATH), exist_ok=True)
    if os.path.exists(ZIP_FILE_PATH):
        print(f"[Pipeline] ZIP file already exists at {ZIP_FILE_PATH}. Skipping download.")
        return

    print(f"[Pipeline] Downloading dataset from {DATASET_URL}...")
    try:
        def progress_callback(block_num, block_size, total_size):
            read_so_far = block_num * block_size
            if total_size > 0:
                percent = min(100.0, read_so_far * 100 / total_size)
                sys.stdout.write(f"\r[Pipeline] Download Progress: {percent:.1f}% ({read_so_far / (1024*1024):.2f} MB / {total_size / (1024*1024):.2f} MB)")
            else:
                sys.stdout.write(f"\r[Pipeline] Download Progress: {read_so_far / (1024*1024):.2f} MB downloaded")
            sys.stdout.flush()

        urllib.request.urlretrieve(DATASET_URL, ZIP_FILE_PATH, progress_callback)
        print("\n[Pipeline] Download completed successfully!")
    except Exception as e:
        print(f"\n[Pipeline] [ERROR] Failed to download dataset: {e}", file=sys.stderr)
        traceback.print_exc()
        sys.exit(1)

def clean_season(season_raw, dates):
    """Normalizes the season name to a consistent string format (e.g. '2021' or '2007/08')."""
    if not season_raw:
        if dates and len(dates) > 0:
            # Parse year from date string 'YYYY-MM-DD'
            return dates[0].split("-")[0]
        return "Unknown"
    
    season_str = str(season_raw).strip()
    # If it is a number like 2021.0, convert to '2021'
    if season_str.endswith(".0"):
        season_str = season_str[:-2]
    return season_str

def clean_venue(venue):
    """Cleans and normalizes stadium names."""
    if not venue:
        return "Unknown Venue"
    # Basic normalization to merge slight spelling/formatting variations
    v = venue.strip()
    v = v.replace("M. Chinnaswamy Stadium", "M Chinnaswamy Stadium")
    v = v.replace("M.Chinnaswamy Stadium", "M Chinnaswamy Stadium")
    v = v.replace("MA Chidambaram Stadium, Chepauk", "MA Chidambaram Stadium")
    v = v.replace("MA Chidambaram Stadium, Chepauk, Chennai", "MA Chidambaram Stadium")
    v = v.replace("Punjab Cricket Association IS Bindra Stadium, Mohali", "Punjab Cricket Association Stadium")
    v = v.replace("Punjab Cricket Association Stadium, Mohali", "Punjab Cricket Association Stadium")
    v = v.replace("Wankhede Stadium, Mumbai", "Wankhede Stadium")
    v = v.replace("Feroz Shah Kotla", "Arun Jaitley Stadium")  # Delhi stadium renamed
    v = v.replace("Arun Jaitley Stadium, Delhi", "Arun Jaitley Stadium")
    v = v.replace("Eden Gardens, Kolkata", "Eden Gardens")
    v = v.replace("Rajiv Gandhi International Stadium, Uppal", "Rajiv Gandhi International Stadium")
    return v

def process_match_data(match_json, filename):
    """
    Parses a single match's JSON content and extracts stats.
    Includes comprehensive try-except blocks to achieve high fault tolerance.
    """
    try:
        # Schema checks
        if "info" not in match_json:
            print(f"[Pipeline] [WARNING] Skipping file {filename}: Missing 'info' block.")
            return None
        
        info = match_json["info"]
        innings_list = match_json.get("innings", [])

        # Validate core fields
        teams = info.get("teams", [])
        if len(teams) < 2:
            print(f"[Pipeline] [WARNING] Skipping file {filename}: Less than 2 teams recorded.")
            return None
        
        dates = info.get("dates", [])
        season = clean_season(info.get("season"), dates)
        venue = clean_venue(info.get("venue", "Unknown Venue"))
        
        toss = info.get("toss", {})
        toss_winner = toss.get("winner")
        toss_decision = toss.get("decision") # 'bat' or 'field'
        
        outcome = info.get("outcome", {})
        winner = outcome.get("winner") # None if tie or no result
        result_type = outcome.get("result") # 'tie', 'no result', or None (normal win)

        match_stats = {
            "season": season,
            "venue": venue,
            "teams": teams,
            "toss_winner": toss_winner,
            "toss_decision": toss_decision,
            "winner": winner,
            "result_type": result_type,
            "batting_first_team": None,
            "batting_second_team": None,
            "player_performance": {
                "batsmen": {}, # name -> {runs, balls_faced, fours, sixes, out}
                "bowlers": {}  # name -> {runs_conceded, legal_balls, wickets}
            },
            "innings_scores": [0, 0] # [1st inn runs, 2nd inn runs]
        }

        # Determine who batted first vs second
        # The order of innings in cricsheet is chronological
        # So innings[0] is 1st innings, innings[1] is 2nd innings (if played)
        if len(innings_list) > 0:
            match_stats["batting_first_team"] = innings_list[0].get("team")
            # If toss winner chose bat, then toss winner is batting_first
            # If they chose field, the other team is batting first
            if not match_stats["batting_first_team"] and toss_winner and toss_decision:
                if toss_decision == "bat":
                    match_stats["batting_first_team"] = toss_winner
                else:
                    match_stats["batting_first_team"] = teams[0] if teams[0] != toss_winner else teams[1]
        
        if len(teams) == 2:
            match_stats["batting_second_team"] = teams[0] if teams[0] != match_stats["batting_first_team"] else teams[1]

        # Parse ball-by-ball details
        for idx, inn in enumerate(innings_list):
            if idx >= 2: 
                break # We only care about standard 1st and 2nd innings (exclude super overs)
            
            inn_team = inn.get("team")
            overs = inn.get("overs", [])
            
            total_inn_runs = 0
            for over_data in overs:
                deliveries = over_data.get("deliveries", [])
                for d in deliveries:
                    batter = d.get("batter")
                    bowler = d.get("bowler")
                    
                    if not batter or not bowler:
                        continue # Skip corrupted delivery record
                    
                    runs_data = d.get("runs", {})
                    runs_bat = runs_data.get("batter", 0)
                    runs_extras = runs_data.get("extras", 0)
                    runs_total = runs_data.get("total", 0)
                    
                    total_inn_runs += runs_total
                    
                    # Extras details
                    extras = d.get("extras", {})
                    wides = extras.get("wides", 0)
                    noballs = extras.get("noballs", 0)
                    legbyes = extras.get("legbyes", 0)
                    byes = extras.get("byes", 0)
                    
                    # --- Batsman Stats ---
                    if batter not in match_stats["player_performance"]["batsmen"]:
                        match_stats["player_performance"]["batsmen"][batter] = {
                            "runs": 0, "balls_faced": 0, "fours": 0, "sixes": 0, "out": False
                        }
                    
                    b_stats = match_stats["player_performance"]["batsmen"][batter]
                    b_stats["runs"] += runs_bat
                    # Wides do not count as balls faced by the batsman
                    if wides == 0:
                        b_stats["balls_faced"] += 1
                    if runs_bat == 4:
                        b_stats["fours"] += 1
                    elif runs_bat == 6:
                        b_stats["sixes"] += 1

                    # Ensure non-striker is recorded too (for innings counting, though runs=0)
                    non_striker = d.get("non_striker")
                    if non_striker and non_striker not in match_stats["player_performance"]["batsmen"]:
                        match_stats["player_performance"]["batsmen"][non_striker] = {
                            "runs": 0, "balls_faced": 0, "fours": 0, "sixes": 0, "out": False
                        }

                    # --- Bowler Stats ---
                    if bowler not in match_stats["player_performance"]["bowlers"]:
                        match_stats["player_performance"]["bowlers"][bowler] = {
                            "runs_conceded": 0, "legal_balls": 0, "wickets": 0
                        }
                    
                    bow_stats = match_stats["player_performance"]["bowlers"][bowler]
                    # Bowler runs: counts runs_bat + wides + noballs. Leg-byes and byes are field extras.
                    bowler_runs_conceded = runs_bat + wides + noballs
                    bow_stats["runs_conceded"] += bowler_runs_conceded
                    
                    # Legal balls: excludes wides and noballs
                    if wides == 0 and noballs == 0:
                        bow_stats["legal_balls"] += 1

                    # --- Wickets ---
                    # Handles both v1.x list format "wickets" and older single "wicket" object
                    wickets_list = []
                    if "wickets" in d:
                        wickets_list = d["wickets"]
                    elif "wicket" in d:
                        wickets_list = [d["wicket"]]
                        
                    for w in wickets_list:
                        out_player = w.get("player_out")
                        w_kind = w.get("kind", "")
                        
                        # Mark batsman as out
                        if out_player:
                            if out_player not in match_stats["player_performance"]["batsmen"]:
                                match_stats["player_performance"]["batsmen"][out_player] = {
                                    "runs": 0, "balls_faced": 0, "fours": 0, "sixes": 0, "out": False
                                }
                            match_stats["player_performance"]["batsmen"][out_player]["out"] = True
                        
                        # Bowler wicket credit check:
                        # Standard bowler wickets: bowled, caught, caught and bowled, lbw, stumped, hit wicket
                        # Run out, retired hurt/out, obstructing the field are NOT credited to the bowler.
                        if w_kind in ["bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"]:
                            bow_stats["wickets"] += 1

            match_stats["innings_scores"][idx] = total_inn_runs

        return match_stats
    except Exception as e:
        print(f"[Pipeline] [ERROR] Exception processing file {filename}: {e}")
        # Print first few lines of error to avoid excessive logs
        traceback.print_exc(limit=3)
        return None

def aggregate_stats(matches):
    """Combines individual match stats into aggregated dashboard JSON structures."""
    # Data templates
    seasons = set()
    teams = set()
    venues = set()

    for m in matches:
        seasons.add(m["season"])
        venues.add(m["venue"])
        for t in m["teams"]:
            teams.add(t)

    # Initialize aggregations
    # 1. Team stats: season -> team -> {played, won, tied, no_result, win_rate}
    # and "Overall" -> team -> ...
    team_agg = {}
    
    # 2. Player batting stats: season -> player -> {runs, balls, fours, sixes, outs, innings, avg, sr, fifties, hundreds}
    # and "Overall" -> player -> ...
    batting_agg = {}
    
    # 3. Player bowling stats: season -> player -> {runs_conceded, legal_balls, wickets, innings, econ, avg, sr, overs}
    # and "Overall" -> player -> ...
    bowling_agg = {}
    
    # 4. Toss stats: season -> {tosses, toss_winner_won, decision_bat, decision_field, bat_first_won, chase_won}
    toss_agg = {}
    
    # 5. Venue stats: venue -> {matches, bat_first_won, chase_won, avg_1st_runs, avg_2nd_runs, highest_score, toss_bat, toss_field}
    venue_agg = {}

    # Initialize nested dicts
    all_keys = list(seasons) + ["Overall"]
    for k in all_keys:
        team_agg[k] = {}
        batting_agg[k] = {}
        bowling_agg[k] = {}
        toss_agg[k] = {
            "tosses": 0, "toss_winner_won": 0, "decision_bat": 0, "decision_field": 0,
            "bat_first_won": 0, "chase_won": 0, "total_outcome_matches": 0
        }

    # Aggregate match by match
    for m in matches:
        s = m["season"]
        v = m["venue"]
        winner = m["winner"]
        res_type = m["result_type"]
        teams_m = m["teams"]
        t_winner = m["toss_winner"]
        t_decision = m["toss_decision"]
        bat_first = m["batting_first_team"]
        bat_second = m["batting_second_team"]
        
        # --- Venue Stats ---
        if v not in venue_agg:
            venue_agg[v] = {
                "matches": 0, "bat_first_won": 0, "chase_won": 0,
                "total_runs_1st": 0, "total_runs_2nd": 0,
                "valid_1st_innings": 0, "valid_2nd_innings": 0,
                "highest_score": 0, "toss_bat": 0, "toss_field": 0
            }
        v_agg = venue_agg[v]
        v_agg["matches"] += 1
        
        if t_decision == "bat":
            v_agg["toss_bat"] += 1
        elif t_decision == "field":
            v_agg["toss_field"] += 1
            
        if m["innings_scores"][0] > v_agg["highest_score"]:
            v_agg["highest_score"] = m["innings_scores"][0]
        if m["innings_scores"][1] > v_agg["highest_score"]:
            v_agg["highest_score"] = m["innings_scores"][1]
            
        if m["innings_scores"][0] > 0:
            v_agg["total_runs_1st"] += m["innings_scores"][0]
            v_agg["valid_1st_innings"] += 1
        if m["innings_scores"][1] > 0:
            v_agg["total_runs_2nd"] += m["innings_scores"][1]
            v_agg["valid_2nd_innings"] += 1

        if winner:
            if winner == bat_first:
                v_agg["bat_first_won"] += 1
            elif winner == bat_second:
                v_agg["chase_won"] += 1

        # --- Team Performance ---
        for team in teams_m:
            for s_key in [s, "Overall"]:
                if team not in team_agg[s_key]:
                    team_agg[s_key][team] = {"played": 0, "won": 0, "tied": 0, "no_result": 0}
                team_agg[s_key][team]["played"] += 1
                
                if winner == team:
                    team_agg[s_key][team]["won"] += 1
                elif res_type == "tie":
                    team_agg[s_key][team]["tied"] += 1
                elif res_type == "no result" or (not winner and res_type):
                    team_agg[s_key][team]["no_result"] += 1
                elif winner and winner != team:
                    pass # Lost

        # --- Toss Analytics ---
        for s_key in [s, "Overall"]:
            t_data = toss_agg[s_key]
            if t_winner:
                t_data["tosses"] += 1
                if t_decision == "bat":
                    t_data["decision_bat"] += 1
                elif t_decision == "field":
                    t_data["decision_field"] += 1
                    
                if winner:
                    t_data["total_outcome_matches"] += 1
                    if winner == t_winner:
                        t_data["toss_winner_won"] += 1
                    
                    if winner == bat_first:
                        t_data["bat_first_won"] += 1
                    elif winner == bat_second:
                        t_data["chase_won"] += 1

        # --- Player Performances ---
        perf = m["player_performance"]
        
        # Batter Aggregate
        for name, b_m in perf["batsmen"].items():
            for s_key in [s, "Overall"]:
                if name not in batting_agg[s_key]:
                    batting_agg[s_key][name] = {
                        "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "outs": 0, "innings": 0,
                        "fifties": 0, "hundreds": 0
                    }
                b_agg = batting_agg[s_key][name]
                b_agg["runs"] += b_m["runs"]
                b_agg["balls"] += b_m["balls_faced"]
                b_agg["fours"] += b_m["fours"]
                b_agg["sixes"] += b_m["sixes"]
                if b_m["out"]:
                    b_agg["outs"] += 1
                # If they faced balls or scored runs, count as batting innings
                if b_m["balls_faced"] > 0 or b_m["runs"] > 0:
                    b_agg["innings"] += 1
                
                # Check 50 / 100 in this match
                if b_m["runs"] >= 100:
                    b_agg["hundreds"] += 1
                elif b_m["runs"] >= 50:
                    b_agg["fifties"] += 1

        # Bowler Aggregate
        for name, bo_m in perf["bowlers"].items():
            for s_key in [s, "Overall"]:
                if name not in bowling_agg[s_key]:
                    bowling_agg[s_key][name] = {
                        "runs_conceded": 0, "legal_balls": 0, "wickets": 0, "innings": 0
                    }
                bo_agg = bowling_agg[s_key][name]
                bo_agg["runs_conceded"] += bo_m["runs_conceded"]
                bo_agg["legal_balls"] += bo_m["legal_balls"]
                bo_agg["wickets"] += bo_m["wickets"]
                if bo_m["legal_balls"] > 0:
                    bo_agg["innings"] += 1

    # --- Post Processing & Derived Calculations ---
    # Compute win rates
    for s_key in team_agg:
        for team in team_agg[s_key]:
            t_data = team_agg[s_key][team]
            denom = t_data["played"] - t_data["no_result"]
            if denom > 0:
                t_data["win_rate"] = round((t_data["won"] / denom) * 100, 2)
            else:
                t_data["win_rate"] = 0.0

    # Compute batter stats: average, strike_rate
    for s_key in batting_agg:
        for name in batting_agg[s_key]:
            b_data = batting_agg[s_key][name]
            # Average: runs / outs
            if b_data["outs"] > 0:
                b_data["avg"] = round(b_data["runs"] / b_data["outs"], 2)
            else:
                # Undefeated!
                b_data["avg"] = b_data["runs"]
                
            # Strike rate: (runs / balls) * 100
            if b_data["balls"] > 0:
                b_data["sr"] = round((b_data["runs"] / b_data["balls"]) * 100, 2)
            else:
                b_data["sr"] = 0.0

    # Compute bowler stats: overs, economy, average, strike_rate
    for s_key in bowling_agg:
        for name in bowling_agg[s_key]:
            bo_data = bowling_agg[s_key][name]
            balls = bo_data["legal_balls"]
            
            # Overs (as decimal representations, e.g. 10.2 overs is 10 overs 2 balls)
            overs_full = balls // 6
            overs_rem = balls % 6
            bo_data["overs"] = round(overs_full + (overs_rem / 10), 1)
            
            # Total overs for division
            overs_div = balls / 6
            
            # Economy: runs / overs
            if overs_div > 0:
                bo_data["econ"] = round(bo_data["runs_conceded"] / overs_div, 2)
            else:
                bo_data["econ"] = 0.0
                
            # Average: runs / wickets
            if bo_data["wickets"] > 0:
                bo_data["avg"] = round(bo_data["runs_conceded"] / bo_data["wickets"], 2)
                bo_data["sr"] = round(balls / bo_data["wickets"], 2)
            else:
                bo_data["avg"] = float("inf")
                bo_data["sr"] = float("inf")

    # Complete Venue aggregates
    for v in venue_agg:
        v_agg = venue_agg[v]
        v_agg["avg_1st_runs"] = round(v_agg["total_runs_1st"] / v_agg["valid_1st_innings"], 1) if v_agg["valid_1st_innings"] > 0 else 0
        v_agg["avg_2nd_runs"] = round(v_agg["total_runs_2nd"] / v_agg["valid_2nd_innings"], 1) if v_agg["valid_2nd_innings"] > 0 else 0
        # Delete helper counters
        del v_agg["total_runs_1st"]
        del v_agg["total_runs_2nd"]
        del v_agg["valid_1st_innings"]
        del v_agg["valid_2nd_innings"]

    # Package into finalized dashboard state
    # Sort seasons chronologically (e.g. 2008, 2009, ..., 2024, etc.)
    sorted_seasons = sorted([s for s in seasons if s != "Overall"])
    
    # Compress/Filter Top Players to keep file size reasonable for frontend loading,
    # but still cover a wide range. Let's keep top 150 batsmen and top 150 bowlers per season and overall.
    # We rank batsmen by runs, and bowlers by wickets.
    for s_key in all_keys:
        # Batsmen ranking
        batters_list = [{"name": n, **stats} for n, stats in batting_agg[s_key].items() if stats["runs"] > 0]
        batters_list.sort(key=lambda x: x["runs"], reverse=True)
        # Keep top 150
        batting_agg[s_key] = batters_list[:150]
        
        # Bowler ranking
        bowlers_list = [{"name": n, **stats} for n, stats in bowling_agg[s_key].items() if stats["legal_balls"] > 0]
        # Replace float('inf') with None/Null for valid JSON formatting
        for b in bowlers_list:
            if b["avg"] == float("inf"): b["avg"] = None
            if b["sr"] == float("inf"): b["sr"] = None
            
        bowlers_list.sort(key=lambda x: x["wickets"], reverse=True)
        # Keep top 150
        bowling_agg[s_key] = bowlers_list[:150]

    return {
        "metadata": {
            "last_updated": datetime.now().isoformat(),
            "total_matches_processed": len(matches),
            "seasons": sorted_seasons
        },
        "teams": team_agg,
        "batting": batting_agg,
        "bowling": bowling_agg,
        "toss": toss_agg,
        "venues": venue_agg
    }

def main():
    # 1. Download
    download_dataset()

    # 2. Extract and Process on-the-fly to ensure high performance
    print(f"[Pipeline] Opening ZIP archive at {ZIP_FILE_PATH}...")
    processed_matches = []
    skipped_files = []
    
    try:
        with zipfile.ZipFile(ZIP_FILE_PATH, 'r') as zip_ref:
            file_list = [f for f in zip_ref.namelist() if f.endswith('.json') and not f.startswith('__')]
            print(f"[Pipeline] Found {len(file_list)} JSON match files in the ZIP archive.")
            
            for idx, file_name in enumerate(file_list):
                try:
                    content = zip_ref.read(file_name)
                    match_data = json.loads(content.decode('utf-8'))
                    parsed = process_match_data(match_data, file_name)
                    if parsed:
                        processed_matches.append(parsed)
                    else:
                        skipped_files.append((file_name, "Incomplete data / schema mismatch"))
                except Exception as file_err:
                    skipped_files.append((file_name, str(file_err)))
                
                # Show parsing progress every 50 files
                if idx > 0 and idx % 100 == 0:
                    sys.stdout.write(f"\r[Pipeline] Processed {idx}/{len(file_list)} matches...")
                    sys.stdout.flush()
            
            print(f"\n[Pipeline] Completed parsing. Processed successfully: {len(processed_matches)}, Skipped: {len(skipped_files)}")

    except Exception as e:
        print(f"[Pipeline] [ERROR] Failed to read zip file: {e}", file=sys.stderr)
        traceback.print_exc()
        sys.exit(1)

    # 3. Aggregate
    print("[Pipeline] Aggregating matches into final dashboard dataset...")
    aggregated_data = aggregate_stats(processed_matches)

    # 4. Save to dashboard public assets
    os.makedirs(os.path.dirname(OUTPUT_JSON_PATH), exist_ok=True)
    try:
        with open(OUTPUT_JSON_PATH, 'w', encoding='utf-8') as f:
            json.dump(aggregated_data, f, indent=2, ensure_ascii=False)
        print(f"[Pipeline] Final aggregated JSON saved successfully to {OUTPUT_JSON_PATH}")
        print(f"[Pipeline] File size: {os.path.getsize(OUTPUT_JSON_PATH) / (1024*1024):.2f} MB")
    except Exception as e:
        print(f"[Pipeline] [ERROR] Failed to save aggregated JSON: {e}", file=sys.stderr)
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    main()
