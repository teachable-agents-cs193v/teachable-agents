
# Cost Controls
Since our platform uses an AI API for Pip, we have implemented measures to reduce the risk of excessive API usage. 

## Rate Limiting 
First, we implemented server-side rate limiting to restrict the number of requests a user can make within a minute, hour and day. Users are limited to 8 messages per minute, 60 messages per hour, and 150 messages per day. We also limit teaching session creation to 30 sessions per hour and 100 per day, and saving or ending sessions to 120 requests per hour and 500 per day. 

Furthermore, we stored the rate-limit counters in our PostgreSQL database. This allowed for rate limits to be consistent across devices and server instances. Next, when a user exceeds the rate limit, the backend returns an  HTTP 429 response. This response tells the user that they have requested too many times and users receive a friendly error message that tells them when they can request again. If there is no API key configured then the application uses a scripted version of Pip. Also, rate limiting is enforced before the teaching session is loaded so it preserves our API quota. 

## Token and Cost Limits 
Moreover, students' messages to Pip are limited to 1,500 characters and the AI API calls have token limits. This helps in the cases of when users submit very long messages that could consume a significant number of tokens and thus increase API costs. We implemented a spending cap using LLM_MAX_SPEND_USD configuration. Using the Anthropic Console, we set a spending limit for the entire application. A 20-message teaching session is about $0.03. 

## Limitations

Our rate limits are per user and the only application-wide cap is the provider's spend limit, so many users together could still reach it so including this can help ensure that we don’t go over the API plan or have excessive costs. 

## Relevant Pull Requests
- [PR #79: Session rate limiting](https://github.com/teachable-agents-cs193v/teachable-agents/pull/79)
- [PR #80: AI learner turn rate limiting](https://github.com/teachable-agents-cs193v/teachable-agents/pull/80)
- [PR #81: Spending controls](https://github.com/teachable-agents-cs193v/teachable-agents/pull/81)
