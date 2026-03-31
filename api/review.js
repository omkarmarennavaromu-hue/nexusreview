// api/review.js
// This endpoint receives code, sends it to an AI API, and returns a review.

// IMPORTANT: In a production environment, store your API key in environment variables.
// For Vercel: use `process.env.AI_API_KEY` in your project settings.
// For local testing, you can set it in a .env file (but don't commit it).

// Supported AI API: This example uses OpenAI's Chat Completions API.
// You can easily swap the endpoint and payload structure for other providers (Anthropic, Cohere, etc.).

const AI_API_KEY = process.env.AI_API_KEY; // Set this in your environment
const AI_API_URL = 'https://api.openai.com/v1/chat/completions'; // Modify if using a different service

// System prompt to define the AI's role as a code reviewer
const SYSTEM_PROMPT = `You are a senior code reviewer and cybersecurity expert. 
Your task is to analyze the provided code and return a structured review with:
1. **Summary**: Brief overview of the code's purpose and quality.
2. **Issues**: List any bugs, security vulnerabilities, performance concerns, or style problems.
3. **Suggestions**: Specific improvements with code examples if applicable.
4. **Overall Rating**: ⭐️⭐️⭐️⭐️⭐️ style.

Be concise, professional, and actionable. Focus on correctness, security, and best practices.`;

export default async function handler(req, res) {
    // 1. Only allow POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed. Use POST.' });
    }

    // 2. Validate API key exists (server-side)
    if (!AI_API_KEY) {
        console.error('AI_API_KEY is not set in environment variables.');
        return res.status(500).json({ error: 'Server configuration error: API key missing.' });
    }

    // 3. Extract code from request body
    const { code } = req.body;

    if (!code || typeof code !== 'string') {
        return res.status(400).json({ error: 'Invalid request: "code" field is required and must be a string.' });
    }

    if (code.trim().length === 0) {
        return res.status(400).json({ error: 'Code cannot be empty.' });
    }

    // Optional: Truncate very long code to avoid token limits (adjust as needed)
    const MAX_CHARS = 12000;
    let codeToReview = code;
    if (code.length > MAX_CHARS) {
        codeToReview = code.substring(0, MAX_CHARS) + '\n\n... [TRUNCATED] ...';
    }

    try {
        // 4. Prepare the payload for the AI API
        const payload = {
            model: 'gpt-3.5-turbo', // Use 'gpt-4' for deeper analysis if available
            messages: [
                { role: 'system', content: SYSTEM_PROMPT },
                { role: 'user', content: `Please review the following code:\n\n\`\`\`\n${codeToReview}\n\`\`\`` }
            ],
            temperature: 0.3,      // Lower = more focused, deterministic output
            max_tokens: 1500,
            top_p: 1.0,
        };

        // 5. Make the request to the AI API
        const response = await fetch(AI_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${AI_API_KEY}`,
            },
            body: JSON.stringify(payload),
        });

        // 6. Handle API errors
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('AI API error:', response.status, errorData);
            
            // Provide a user-friendly error message
            if (response.status === 401) {
                return res.status(500).json({ error: 'AI service authentication failed. Please check API key.' });
            } else if (response.status === 429) {
                return res.status(503).json({ error: 'Rate limit exceeded. Please try again later.' });
            } else {
                return res.status(502).json({ error: `AI service error: ${errorData.error?.message || response.statusText}` });
            }
        }

        const data = await response.json();

        // 7. Extract the review text from the AI response
        const reviewText = data.choices?.[0]?.message?.content || 'No review generated.';

        // 8. Return success response
        res.status(200).json({ 
            success: true,
            review: reviewText.trim(),
            // Optional: You can include metadata like token usage if needed
            // usage: data.usage
        });

    } catch (error) {
        console.error('Unexpected error in review API:', error);
        res.status(500).json({ 
            error: 'Internal server error. Please try again later.',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
}
