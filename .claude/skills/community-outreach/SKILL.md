---
name: community-outreach
description: Daily community outreach for Bambino. Use when finding prenatal and parent groups, emailing them a discount code, following up, or handling their replies.
---

# Community outreach

**Part of Marketing.** Community outreach runs as its own scheduled task but answers to the Marketing lead (`marketing-charter`). Each run: read the "This week" plan in the project memory note `leads/marketing.md` and follow it within this skill's rules; at the end, replace that file's "Latest outreach:" line with today's one-line result (date, what went out, replies or reach, anything flagged). Things that need George go in that line and the run's summary, or as a `needs:george` issue if they can wait for the next morning digest.

Goal (George, 2026-12-14): keep finding small prenatal and parent groups and offer their families a half-price Premium code. "There must be hundreds of these groups." No paid placements, ever.

Runs every day at 5:53 AM Vancouver from the "Bambino Marketing: community outreach" scheduled task (George wants every lead run first thing). Emails sent then reach Eastern inboxes around 9 AM and sit at the top of Pacific inboxes when people start work. On Saturdays and Sundays, research and handle replies but hold cold emails until Monday. Follow `brand-voice`. Read the project memory note `local-outreach.md` first.

## Where things live

- **Tracker:** Notion "Outreach tracker" under Bambino HQ (data source `collection://436d3b58-3082-81ad-8147-000b2d2f6337`). Every contact gets a row: Name, Status, Type, Region, Channel, Contact, Website, Code, Sent, Follow up, Who sends, Notes, Send here, Message, Subject.
- **Codes:** `node scripts/asc-offer-codes.mjs list|create|deactivate`, on the half-price offer. Log each new code in project files `outreach/codes-README.md`.
- **Email:** the Gmail connector for bambinobabynameapp@gmail.com, which sends as hello@bambinobaby.xyz. Always pass `includeSignature: true`, and write the message in `htmlBody` (simple `<p>` paragraphs), never in `body`. The connector rewrites every web address to a long `https://www.google.com/url?q=...` redirect: in a plain `body` the reader sees that instead of our link, while in `htmlBody` they see the address as written (tested 2026-12-25). Write `&` as `&amp;` in links.
- **Share kit:** bambinobaby.xyz/share (flyer, QR code, posts they can copy).

## Each run, in order

1. **Replies.** Search the mailbox for replies to outreach (`in:inbox newer_than:3d`). Update the row's Status (Replied, Sharing, Declined, Wants payment) and add a note. Answer a friendly reply briefly and plainly. If they ask how to use the code, or say it didn't work, send the group's redeem link (see Codes) and mention that a new code can take a couple of days to start working. If someone asks for payment, mark it Wants payment and don't reply. If a reply needs George (a partnership, an event, a call, press), tell him in the run's thread.
2. **Follow-ups.** For rows with Status Sent and a Follow up date on or before today, send one short nudge in the same Gmail thread (`replyThreadId`). Emails sent before 2026-12-28 showed the long Google redirects in place of our links, so nudges to those rows repeat the group's code and redeem link. Then clear Follow up and add "nudged <date>" to Notes. Never nudge twice.
3. **Code clean-up.** Switch off the code for any row that is still Sent or nudged 4 weeks after Sent. Set Status to "No reply".
4. **Find new groups.** Aim for about 15 new rows a run. Rotate regions so every country gets covered: Canada outside Vancouver, the US, and Australia (UK only if George asks). Good targets:
   - independent prenatal and childbirth classes
   - doula collectives and solo doulas
   - midwifery and birth centres with parent classes
   - prenatal yoga studios
   - mums' groups and parent hubs with a website or newsletter
   - local parenting blogs and newsletters
   - library and community-centre baby programmes run by a named person

   Skip hospitals, big chains, national brands, anything that sells ad space or "sponsored posts", competitors, and Reddit. Before adding a group, check the tracker (search by name and website) so nobody is contacted twice.
5. **Contact route.** Look properly on the contact, about and team pages, and in the footer, for an email address. George found emails on two pages that an earlier run had marked as form-only.
   - **Email found:** Who sends = Claude. Create the code, send the pitch, and fill in the row (Status Sent, Sent today, Follow up in 14 days).
   - **Only a form, Facebook or Instagram:** Who sends = George, Status To contact. Fill in Message (ready to paste, code and redeem link included), Subject, and a direct link in Send here, so it shows in his "George to send" view. Create the code at the same time, so the message is complete.
6. **Report.** Post one short summary in the run's thread: new rows, emails sent, replies, follow-ups, and how many rows are waiting for George. Only bring something to George when it needs him.

## Limits

- At most 15 cold emails a day. The mailbox is new, and a burst of cold mail can get it flagged as spam. Rows over the limit wait as To contact (Who sends Claude) for the next run.
- One email per organisation. Never email personal addresses scraped from social media; only use addresses the group publishes for contact.
- Never promise features or dates. Never offer money, ads or anything other than the code and the share kit.
- If the mailbox shows bounces or a spam warning, stop sending and tell George.

## Codes

Name each code after the group: uppercase letters and digits, short and readable, such as `DOULASVAN` or `SHIREMUMS`. Each code allows 500 redemptions (Apple's minimum) and doesn't expire. A new code can take 2 to 3 days to start working, so create it when you send. **Redeem link:** every email or message that hands out a code also carries its one-tap link, so nobody has to find the code screen in the App Store:

`https://apps.apple.com/redeem?ctx=offercodes&id=6773164657&code=<CODE>`

`6773164657` is Bambino's Apple app id. On an iPhone the link opens the App Store with the code filled in, offers to install Bambino if needed, and unlocks Premium at the offer price. `node scripts/asc-offer-codes.mjs create` and `list` print it for each code. Put the link on its own line, and keep the bare code in the sentence too, since some people will type it in. The same link works for the free Premium codes in `outreach/free-premium-press-codes.csv`.

## Links

Never paste a bare App Store link. The redeem link already tells us the group (its code shows in Apple's sales report). If an email needs a plain download link, use `bambinobaby.xyz/app?c=outreach` (press pitches: `?c=press`), so installs show as that channel in App Store Connect; `bambinobaby.xyz/share` links to the kit, whose links count as `share-kit`. The full list is in `website/README.md` ("Channel links").

For a group in a US state or Australian state with a page at `bambinobaby.xyz/names/<state>-baby-names/`, add one line linking it (check the page loads first). Elsewhere the redeem link is enough. Don't link the "Do we agree?" game: it had 3 visitors in its first two weeks (2026-12-21).

## The pitch

Write it as George, first person, plain and short. Personalise the first line to what the group does. Cover four things:
- what Bambino does, using the positioning line from `brand-voice`
- that we're not paying for advertising
- the group's own half-price code and its one-tap redeem link
- bambinobaby.xyz/share

End with "If it isn't a fit, no problem at all." Subject: "A baby name app for your families" (or similar). Don't say "on your own phone" (George dislikes it; the first emails on 2026-12-14 still did). Template:

> I'm George, and I make Bambino, a baby name app for couples, here in the Vancouver area. Bambino helps couples choose a baby name together. Swipe through baby names and find matches with your partner. Every name comes with its meaning, origin and how popular it's been over the years.
>
> I'm not looking to pay for advertising, but I think it could be a nice extra for the couples you work with. Bambino is free to download, and I've set up a code just for your families that gives them Premium at half price: <CODE>. On an iPhone, this link opens the App Store with the code already filled in:
>
> https://apps.apple.com/redeem?ctx=offercodes&id=6773164657&code=<CODE>
>
> Everything you'd need to share it is at bambinobaby.xyz/share, including a printable flyer and a few short posts you can copy.

For a group outside Vancouver, drop "here in the Vancouver area".
