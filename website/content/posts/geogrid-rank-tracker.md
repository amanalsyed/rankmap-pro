---
title: Geogrid Rank Tracker: How It Works and How to Read a Grid
seoTitle: Geogrid Rank Tracker: How It Works and How to Read a Grid
description: What a geogrid rank tracker is, how a scan works, how to read its colors, numbers and scores, and how the best geogrid rank trackers compare.
date: 2026-12-25
updated: 2027-01-01
keyword: geogrid rank tracker
---

A geogrid rank tracker checks where a business ranks on Google Maps from many points laid out in a grid around it, then shows the result as a colored map. Instead of one number for a whole city, you see your rank street by street: green where you're in the top three, red where customers can't find you.

This guide explains how geogrid rank tracking works, how to read a grid without being misled by its scores, which grid size and settings to use, and how the best geogrid rank trackers compare on what they actually cost.

## What is a geogrid rank tracker?

A geogrid rank tracker (also written geo grid rank tracker, or called a local ranking grid or local search grid) is a local SEO tool that runs the same Google Maps search from a set of map coordinates and records the business's position at each one.

The idea exists because of how Google ranks local results. Google says local results are based mainly on [relevance, distance and prominence](https://support.google.com/business/answer/7091?hl=en). Distance means every searcher sees a slightly different list depending on where they are. A dentist can be first for "dentist" at their front door and 15th two miles away. A normal rank tracker that reports one position for "dentist in Denver" hides all of that.

A geogrid makes the distance effect visible. Each point on the grid acts like a customer standing at that spot and typing the keyword. Put the answers on a map and you can see exactly where the business is strong, where it fades, and where a competitor takes over.

Geogrid tracking was popularised by Local Falcon. Localogy credits Local Falcon's creator, Yan Gilbert, with [inventing geo-grid rank tracking](https://www.localogy.com/2024/09/geo-grid-rank-tracking-the-competitive-edge-multi-location-businesses-need/), and most tools since have followed the same basic layout.

### Geogrid ranking vs a single rank check

| | Single-point rank check | Geogrid ranking |
| --- | --- | --- |
| What it searches from | One location (a city, ZIP or one pin) | Many coordinates in a grid |
| What you get | One position | A position at every point, plus summary scores |
| Shows where you fade with distance | No | Yes |
| Shows who beats you in each area | Only at that one spot | At every point |
| Best for | A quick spot check | Seeing a whole service area and tracking it over time |

If you only need a quick answer from one spot, our guide on [how to check your Google Maps ranking](/blog/check-google-maps-ranking) covers four free manual methods. A geogrid is for when you need the whole picture.

## How geogrid rank tracking works

Every geogrid tool follows the same steps, even if the screens look different.

1. **Pick the business and keyword.** You choose a Google Business Profile and the search term a customer would use, such as "emergency plumber". Use the customer's words, not the business name.
2. **Set the centre point.** Usually the business address. Some tools let you move the grid away from the address, which LocalViking calls [Justify Grid Center](https://help.localviking.com/en/articles/2893952-geogrid-rank-tracking-explained). That's useful when the business wants customers in a town next door.
3. **Choose the grid size.** A 3×3 grid has 9 points, a 5×5 has 25, a 7×7 has 49. Larger tools go up to 21×21.
4. **Choose the spacing.** This is the distance between neighbouring points, for example 0.5 miles or 2 km.
5. **Run the scan.** The tool searches the keyword from each point's coordinates and reads the list of businesses that come back.
6. **Read the map.** Each point shows the business's position there, usually as a colored pin with a number.

### Grid size and spacing decide how much ground you cover

The width of a square grid is the spacing multiplied by one less than the number of points on a side. A 5×5 grid with 1 km spacing is 4 km wide. A 7×7 grid at 0.5 miles is 3 miles wide. Double the spacing and you double the area, without adding a single extra point.

| Grid | Points | Spacing | Width covered |
| --- | --- | --- | --- |
| 3×3 | 9 | 2 km | 4 km (about 2.5 miles) |
| 5×5 | 25 | 1 km | 4 km |
| 7×7 | 49 | 0.5 miles | 3 miles |
| 9×9 | 81 | 1 mile | 8 miles |

That matters for two reasons. Points spread too far apart can miss changes that happen within a few blocks in a busy city. Points spread far beyond the area the business serves fill the grid with red that says nothing useful. The [grid size table in our rank checking guide](/blog/check-google-maps-ranking) suggests a starting point for small towns, mid-size cities and large metros.

### How deep each point checks

Tools don't read every business Google could show. They stop at a set depth, and anything below it is "not ranked":

- **Semrush's Map Rank Tracker** checks [the top 20 businesses at each pin](https://www.semrush.com/kb/1399-map-rank-tracker).
- **Whitespark's Local Ranking Grids** track [up to position 100](https://whitespark.ca/local-ranking-grids/).
- **Geogrid.dev's free checker** reads [the first page of results, positions 1 to 10](https://geogrid.dev/tools/local-rank-check).
- **RankMap Pro** checks the top 20.

A deeper check tells you whether a red point means "position 22, nearly there" or "position 80, nowhere". A shallower check is fine when all you care about is the top results that customers actually see.

### Where the data comes from

Tools collect rankings in different ways, and it changes what they can track. LocalViking, for example, offers two modes. Its Places API mode [uses your own Google Places API key, which Google bills you for, and can't track service-area businesses](https://localviking.com/geogrid-visibility-tracking) that hide their address. Its SAB mode collects data its own way and works for both. If the business you track has no public address, check that the tool supports service-area businesses before you pay.

## How to read a geogrid

A geogrid looks simple, but the colors and scores mean slightly different things in different tools. Here's how to read one properly.

### What the colors mean

Most tools use a traffic-light scale, but the cut-offs vary:

| Tool | Green | Yellow or amber | Orange | Red |
| --- | --- | --- | --- | --- |
| BrightLocal Local Search Grid | 1 to 3 | 4 to 10 | 11 to 20 | Over 20 |
| Synup rank grid | 1 to 3 | 4 to 9 | | 10 and below |
| RankMap Pro | 1 to 3 | 4 to 10 | | 11 or lower, or not found |

BrightLocal's bands come from its [report help page](https://help.brightlocal.com/hc/en-us/articles/37025102315666-How-Do-I-Understand-a-Local-Search-Grid-Report-New-Platform) and Synup's from its guide to [reading the rank grid](https://synup.com/kb/seo/read-the-rank-grid). Green almost always means the top three, because the top three is what shows in the local 3-pack on a Google search. The point where green turns to red is what changes, so a "red" pin in one tool can be a yellow pin in another.

### What the numbers mean

- **A number** is the business's position at that point. 1 is first, ignoring ads.
- **20+** means the business wasn't found within the depth the tool checked. Local Falcon says 20+ means [your listing isn't showing there or ranks so low it's effectively absent](https://www.localfalcon.com/knowledge-base/kb72-how-to-read-a-scan-report).
- **A dash** usually means the same: not found. In BrightLocal it means [not in the top 100](https://help.brightlocal.com/hc/en-us/articles/37025102315666-How-Do-I-Understand-a-Local-Search-Grid-Report-New-Platform).
- **KP** in Local Falcon means Google showed a Knowledge Panel for one business instead of a list at that point.
- **A grey point** in some tools means the check failed. That's missing data, not a bad rank, so a grid with many grey points deserves less trust.

### The summary scores: average rank, ARP, ATRP and SoLV

Every geogrid rank tracker sums the grid up in one or two numbers. These are the most common:

- **Average rank:** the positions at every point added up and divided by the number of points. The catch is what a tool does with points where you weren't found. Semrush [counts anything below 20 as 21](https://www.semrush.com/kb/1399-map-rank-tracker). BrightLocal [counts a dash as 101](https://help.brightlocal.com/hc/en-us/articles/37025102315666-How-Do-I-Understand-a-Local-Search-Grid-Report-New-Platform).
- **ARP (average rank position):** Local Falcon's average across [only the top 20 visible results](https://localfalcon.com/knowledge-base/kb25-what-does-arp-atrp-mean).
- **ATRP (average total rank position):** Local Falcon's average across all grid points, including positions outside the top 20.
- **SoLV (share of local voice):** Local Falcon's name for how often you appear in the top three across the scan, [scored out of 100](https://www.localfalcon.com/knowledge-base/kb72-how-to-read-a-scan-report). Other tools call it top-3 share or top-3 coverage.

### Same grid, very different scores

To see why the method matters, take one 3×3 grid for "plumber". The business ranks 1 at the centre, then 2, 4, 3, 8, 2, not found, 6 and 12 at the other eight points.

| How the score is worked out | Result |
| --- | --- |
| Top-3 share (SoLV-style) | 4 of 9 points, 44% |
| Top-10 share | 7 of 9 points, 78% |
| Average of the 8 points where it was found | 4.8 |
| Average with "not found" counted as 21 | 6.6 |
| Average with "not found" counted as 101 | 15.4 |

All five numbers describe the same grid. One missing point moves the average from 4.8 to 15.4 depending on the tool. That's why you should never compare an average rank from one tool with an average rank from another, and why you should always look at the pins themselves before you trust the summary.

RankMap Pro's average counts only the pins where the business was found, so read it next to the number of red "not found" pins in the results list.

### Which score to watch

- **Top-3 share** is the best single number for most businesses, because the top three is what wins calls from the 3-pack. It also isn't dragged around by a few far-away points.
- **Average rank** is useful for tracking one business in one tool over time, as long as the grid and keyword stay the same.
- **Not-found count** tells you how much of the area you're invisible in. Watch it shrink.

Pipelineon makes a good point about averages: an average can [hide gains in some neighbourhoods and losses in others](https://pipelineon.com/blog/google-maps-rank-grid/). If the north side went from green to red while the south went from red to green, the average barely moves. Compare the pins, not just the score.

## Common geogrid patterns and what they mean

Once you've read a few grids, the same shapes keep coming up. Each one points to a different fix.

- **Green in the middle, fading to red at the edges.** This is normal. Distance is part of the ranking, so every business fades as you move away. What matters is how fast you fade compared with competitors, and whether the red starts before the edge of your service area.
- **Red right next to the business.** This is the serious one. When a business can't rank on its own doorstep, it's usually a relevance problem, not a distance one. Check that the primary category matches the keyword. Our guide to [GMB categories](/blog/gmb-categories) shows how to see what the top competitors use.
- **Strong on one side of town, weak on the other.** A competitor is likely stronger there, or closer. Click the red points to see who ranks above you, then compare their profile with yours using a [Google Business Profile audit](/blog/google-business-profile-audit).
- **Green for one keyword, red for a similar one.** If "dentist" is green and "emergency dentist" is red, the profile probably doesn't signal that service. Categories, services and the business description are the places to look.
- **A different winner at every point.** No one owns the market. Steady reviews and a complete profile are often enough to move up across the grid.
- **A new red patch since the last scan.** Something changed: a competitor improved, your profile changed, or Google moved results around. Check what you changed recently before assuming the worst.

Not every red area can be fixed. If a competitor's office sits in the middle of a red patch, distance is working for them, and no amount of optimisation will beat that for every search there. Spend your effort on red areas where you're close enough to compete.

## How to set up a geogrid scan you can trust

A grid is only useful if the next one can be compared with it. These settings make that possible:

1. **One keyword per scan.** Run separate grids for separate services, such as "drain cleaning" and "water heater repair", so you can see which one moved.
2. **Keep the centre, size and spacing the same every time.** Change any of them and you start a new series. Write the settings down with the report.
3. **Match the grid to the service area.** A café needs a much smaller grid than a lawyer who takes clients from across a city.
4. **Scan at the same time of day, during opening hours.** Local Falcon notes that [rankings may drop when a business is closed](https://www.localfalcon.com/blog/how-geogrid-rank-tracking-proves-the-value-of-local-seo-services-to-clients), so a scan at midnight can look worse than one at noon for no real reason.
5. **Compare only the same points.** If a point failed in one scan, leave it out of both when you compare.
6. **Give changes time.** After you change a profile, compare grids a few weeks later rather than the next morning. Google doesn't publish a timeline for local ranking changes.

### How often to run a geogrid

For most single-location businesses, a scan every week or two of the same few keywords is plenty. Run an extra one after a big change, such as a new primary category or a move. Agencies reporting to clients often scan weekly so they have a trend line to show. Scanning daily mostly shows normal day-to-day movement and costs more on credit-based tools.

### Is daily rank tracking worth it?

Usually not. Daily rank tracking mostly picks up normal day-to-day movement, and on a credit-based tracker it costs about seven times as much as a weekly scan. It can help for a short spell after a big profile change, or in a very competitive market.

## What a geogrid can't tell you

A geogrid is a measurement of rankings, and nothing more. Keep its limits in mind:

- **It doesn't show search volume.** A keyword can be green everywhere and still bring few calls if nobody searches it. Use your [Business Profile Performance report](/blog/gbp-optimization) to see which searches actually find you.
- **It doesn't show results.** Calls, direction requests and website clicks tell you whether better rankings turned into customers.
- **Each point is a sample.** Real customers search from anywhere, and their results are also shaped by their own history and device. A point is a good estimate of what someone there sees, not a guarantee.
- **It only covers the keyword you entered.** Customers use dozens of variations. Track a few that matter and don't assume the rest behave the same way.

## The best geogrid rank trackers compared

There's no single best geogrid rank tracker. The right one depends on how many businesses and keywords you track, how often, and whether you need scheduled reports for clients. These are the main options, with prices taken from each vendor's own pages in December 2026.

| Tool | Starting price | How it charges | Grid depth | Free option |
| --- | --- | --- | --- | --- |
| [Local Falcon](https://www.localfalcon.com/knowledge-base/kb81-how-much-does-local-falcon-cost-a-complete-guide-to-local-falcons-pricing) | $24.99/month for 7,500 credits | 1 credit per pin | Top 20 for ARP, plus ATRP | |
| [Whitespark Local Ranking Grids](https://whitespark.ca/local-ranking-grids/) | $10/month for 2,000 credits | 1 credit per point | Up to 100 | 200 free credits |
| [BrightLocal Local Search Grid](https://www.brightlocal.com/pricing/) | $41/month, or $31/month billed yearly (Track plan) | Monthly plan, grid for up to 5 keywords | Up to 100 | 14-day free trial |
| [Semrush Map Rank Tracker](https://www.semrush.com/kb/1399-map-rank-tracker) | Free plan, credits on paid Semrush Local plans | 1 credit per pin | Top 20 | 50 credits, 5×5 grid, 1 keyword |
| [LocalViking GeoGrid](https://localviking.com/geogrid-visibility-tracking) | See its pricing page | Places API mode billed by Google | Not stated | |
| [Geogrid.dev free checker](https://geogrid.dev/tools/local-rank-check) | Free for 3×3 | Accounts for larger grids | Top 10 | 3 checks a day, no account |
| [RankMap Pro](/) | Free, or $9 one time for Lifetime | No credits or monthly fee | Top 20 | 1 pin on the free plan |

### Local Falcon

Local Falcon is the tool most people think of for geogrids. It's credit based, with plans from $24.99 a month for 7,500 credits up to $199.99 for 63,000. Each pin uses one credit, so a 5×5 scan of one keyword uses 25 credits. Its reports include SoLV, ARP and ATRP, which is why those terms show up across local SEO.

### Whitespark Local Ranking Grids

Whitespark's grid tool is the cheapest way in for credit-based tracking, at $10 a month for 2,000 credits, with 200 free credits to try it. Grids run from 4 to 225 points, and it checks rankings to position 100, deeper than most tools, so you can see how far off the top results you really are.

### BrightLocal Local Search Grid

BrightLocal includes its grid in a wider local SEO platform. The Track plan costs $41 a month for one location, or $31 a month billed yearly, and covers grids for up to five keywords along with its other tools. It also compares your categories, review count and rating with each competitor on the grid, which helps explain why someone outranks you.

### Semrush Map Rank Tracker

Semrush's free plan gives 50 credits for one 5×5 grid and one keyword, which is enough to try a geogrid without paying. Paid credits come with its local plans. It checks the top 20 and counts anything lower as 21 in its average.

### Local Viking geogrid rank tracking

Local Viking geogrid rank tracking plots 3-pack rankings at GPS points a configurable distance apart, with scheduled rescans and exports to PDF, CSV or timelapse GIF that show a grid changing over time. Its Places API mode runs on your own Google API key, so Google bills you for the searches, and it can't track businesses that hide their address. For those, use its SAB mode. Its pricing page didn't load when we checked, so confirm current prices on its site.

### Free geogrid rank trackers

If you want a free geogrid rank tracker or geogrid local rank checker for a one-off look, geogrid.dev runs a 3×3 grid with points 3 km apart, three times a day without an account, but it only reads positions 1 to 10. Semrush's free plan and Whitespark's free credits are the other easy ways to try a grid before paying.

### RankMap Pro

[RankMap Pro](/) is a Chrome extension that works as a Google Maps rank checker right on the Maps listing, with no separate dashboard to set up.

![RankMap Pro on Google Maps results for plumbers in Austin, with GMB Audit and Check Rank buttons](/blog/rankmap-pro-maps-results-gmb-audit-check-rank.webp "Google Maps results for "plumber austin tx" with RankMap Pro's Check Rank and GMB Audit buttons on each listing")

1. Open the business on Google Maps and click **Check Rank**.
2. Enter the keyword.
3. Click **Generate 3×3 grid** to drop nine pins 2 km apart around the business, or click anywhere on the map to add your own pins, up to 99. To move a pin, remove it and click the new spot.
4. Each pin shows the rank at that spot: green for the top 3, yellow for 4 to 10 and red for 11 or lower, or not in the top 20.
5. Click a pin to see the top 20 businesses at that spot, with you highlighted, and their rating, review count and address.

![RankMap Pro 3×3 Google Maps rank grid for tree service in Miami](/blog/rankmap-pro-rank-check-3x3-grid-results.jpg "A 3×3 RankMap Pro grid for "Tree service" around Affordable Tree Service Inc. in Miami: all nine pins are green with ranks from 1 to 3, the panel shows "9 pins · avg #1.8", each pin is listed with its distance from the business, and the selected pin lists the businesses ranking there, such as Elias Landscaping Inc. at 3 and True Tree Service at 4")

For each step with screenshots, see [how to check Google Maps ranking from any location with RankMap Pro](/blog/check-google-maps-ranking#how-to-check-my-google-maps-ranking-from-many-locations-at-once).

It's built for checking on demand rather than scheduled reporting. Results for the same keyword and pin are kept for 24 hours, but it doesn't run scans for you on a schedule or keep a history of past grids, so save or screenshot the results you want to compare later. Agencies that need automated weekly client reports will want one of the scheduled tools above.

Where it stands out is cost. The free plan includes one pin. The Lifetime plan is a one-time $9 (regular price $19) for up to 99 pins per check, with no credits and no monthly bill. For comparison, scanning three keywords on a 5×5 grid every week uses about 3,900 credits a year on a credit-based tool, which is $300 a year on Local Falcon's cheapest plan even though the plan includes far more credits than that.

### How to choose a geogrid rank tracker

- **Count your scans.** Multiply businesses × keywords × points × scans a month. That's your credit use on a credit-based tool.
- **Decide if you need scheduling.** Client reporting usually needs automatic scans and a trend over time. Checking your own business now and then doesn't.
- **Check service-area support** if the business hides its address.
- **Look for competitor details at each point.** Knowing who beats you, and with how many reviews, is what turns a colored map into a to-do list.
- **Check the depth.** Top 20 is enough for most decisions. Go deeper if you need to see slow progress from far down the list.
- **Try before you pay.** Most tools have a free plan, free credits or a trial.

## Turning red pins into green ones

A grid is only worth running if you act on it. Once you know where you're weak:

1. **Fix relevance first.** If you're red near your own address, check your primary category and services. Our [GBP optimization guide](/blog/gbp-optimization) covers what to fix.
2. **Compare with the winners at each red point.** Look at their categories, review count and how recent their reviews are. A steady flow of new reviews matters more than one big push.
3. **Focus on positions 4 to 10.** Points just outside the top three are usually the quickest wins.
4. **Support the towns you want.** If a town you serve is red, reviews from customers there and a page about that area on your website are the most likely to help.
5. **Re-run the same grid** a few weeks later and compare the same points.

## Common geogrid mistakes

- **Trusting the average without looking at the pins.** One missing point can swing it a long way.
- **Comparing scores from two different tools.** Each one counts missing points differently.
- **Changing the grid between scans,** which makes the comparison meaningless.
- **Using a grid far bigger than the service area,** which wastes credits and fills the map with red that doesn't matter.
- **Ignoring failed or grey points,** which are missing data, not bad rankings.
- **Scanning outside opening hours** and reading a closed-hours dip as a real drop.
- **Celebrating green where the business can't take work** while the areas that bring customers stay red.

## Frequently asked questions

### What is a geogrid in SEO?

In local SEO, a geogrid is a grid of map points around a business. A geogrid rank tracker searches a keyword from each point and shows the business's Google Maps position at every one, so you can see how its ranking changes across an area.

### How does geogrid rank tracking work?

The tool takes a centre point, a grid size and a spacing, then searches the keyword from each point's coordinates and records where the business appears. The results are shown as colored pins on a map with summary scores such as average rank and top-3 share.

### What is the best geogrid rank tracker?

It depends on how you'll use it. Local Falcon and Whitespark suit credit-based tracking at scale, BrightLocal suits agencies that want a full local SEO platform, and RankMap Pro suits anyone who wants to check grids on demand without a monthly fee.

### Is there a free geogrid rank tracker?

Yes. Semrush's free plan includes 50 credits for one 5×5 grid, Whitespark gives 200 free credits, geogrid.dev runs three free 3×3 checks a day, and RankMap Pro's free plan checks one pin at a time from anywhere on the map.

### What does 20+ mean on a geogrid?

It means the business wasn't found in the results the tool checked at that point, usually the top 20. Customers searching from there are very unlikely to see the business.

### What's the difference between ARP, ATRP and SoLV?

They're Local Falcon's scores. ARP is the average rank across the top 20 results, ATRP is the average across every point including those outside the top 20, and SoLV is how often the business appears in the top three, scored out of 100.

### Why is my geogrid red near my own business?

When a business can't rank close to its own address, the cause is usually relevance rather than distance. The primary category may not match the keyword, or the profile may be missing information that competitors include.

### What grid size should I use for a geogrid?

Start with a 3×3 grid for a small town or tight service area, a 5×5 for a mid-size city and a 7×7 or larger for a big metro. Keep points closer together where businesses are dense, and keep the grid inside the area the business actually serves.

### How often should I run a geogrid scan?

Every week or two is enough for most businesses, plus an extra scan after a major profile change. Always use the same keyword, grid and time of day so the scans can be compared.

### Does Local Viking geogrid rank tracking work for service-area businesses?

Its SAB mode does. Its Places API mode only returns businesses with a visible address, so it can't track service-area businesses that hide theirs.

### Is a geogrid the same as a local search grid?

Yes. "Local search grid" is BrightLocal's name for its geogrid tool, and other tools use names like local ranking grid, geo grid or Google Maps ranking grid for the same idea.

### Are geogrid results accurate?

They're a good estimate of what a searcher at each point would see, but not a perfect copy. Real results also depend on the searcher's history and device, and tools collect data in different ways, so treat each point as a sample and watch the trend.

## Try a geogrid on your own business

Open your business on Google Maps, click Check Rank, enter your main keyword and generate a 3×3 grid. In a minute you'll see where you're green, where you're red and who's ahead of you at each spot. [Install RankMap Pro free on Chrome](https://chromewebstore.google.com/detail/ndljgncgegebcbaphdocfhcffedcadmc) to run your first geogrid.
