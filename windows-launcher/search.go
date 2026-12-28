//go:build windows

// Pesquisa web inteligente: cotacoes em tempo real, relogio local, DuckDuckGo, Google Noticias PT-BR e Wikipedia.
package main

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

type webSource struct {
	Title   string `json:"title"`
	URL     string `json:"url"`
	Snippet string `json:"snippet"`
}

const (
	maxSearchResults = 4
	chromeUserAgent  = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

var (
	ddgPattern = regexp.MustCompile(`(?s)<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>.*?<(?:a|div)[^>]*class="result__snippet"[^>]*>(.*?)</(?:a|div)>`)
	tagPattern = regexp.MustCompile(`<[^>]*>`)
	weekdaysPT = []string{"domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"}
	monthsPT   = []string{"", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"}
)

func cleanHTML(s string) string {
	cleaned := tagPattern.ReplaceAllString(html.UnescapeString(s), " ")
	return strings.Join(strings.Fields(cleaned), " ")
}

func formatDateTimePT(t time.Time) string {
	wd := weekdaysPT[int(t.Weekday())]
	mo := monthsPT[int(t.Month())]
	return fmt.Sprintf("%s, %d de %s de %d, %02d:%02d", wd, t.Day(), mo, t.Year(), t.Hour(), t.Minute())
}

func httpGetSearch(address string) ([]byte, error) {
	req, err := http.NewRequest(http.MethodGet, address, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", chromeUserAgent)
	req.Header.Set("Accept-Language", "pt-BR,pt;q=0.9,en;q=0.8")
	client := &http.Client{Timeout: 6 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("status %d", resp.StatusCode)
	}
	return io.ReadAll(io.LimitReader(resp.Body, 2<<20))
}

func containsAny(text string, terms ...string) bool {
	for _, t := range terms {
		if strings.Contains(text, t) {
			return true
		}
	}
	return false
}

func fetchLiveRates(lower string) []webSource {
	if !containsAny(lower, "dolar", "dólar", "usd", "euro", "eur", "libra", "gbp", "cotacao", "cotação", "cambio", "câmbio", "moeda", "bitcoin", "btc", "cripto") {
		return nil
	}

	var out []webSource

	// Taxas cambiais oficiais em tempo real (open.er-api -> fallback Frankfurter)
	var rates map[string]float64
	var refDate string
	var sourceURL string

	if body, err := httpGetSearch("https://open.er-api.com/v6/latest/USD"); err == nil {
		var er struct {
			Result string             `json:"result"`
			Date   string             `json:"time_last_update_utc"`
			Rates  map[string]float64 `json:"rates"`
		}
		if json.Unmarshal(body, &er) == nil && er.Result == "success" && er.Rates["BRL"] > 0 {
			rates = er.Rates
			refDate = er.Date
			sourceURL = "https://open.er-api.com/v6/latest/USD"
		}
	}

	if rates == nil {
		if body, err := httpGetSearch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP"); err == nil {
			var ff struct {
				Date  string             `json:"date"`
				Rates map[string]float64 `json:"rates"`
			}
			if json.Unmarshal(body, &ff) == nil && ff.Rates["BRL"] > 0 {
				rates = ff.Rates
				refDate = ff.Date
				sourceURL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP"
			}
		}
	}

	if rates != nil && rates["BRL"] > 0 {
		brl := rates["BRL"]
		parts := []string{fmt.Sprintf("1 Dólar (USD) = R$ %.2f", brl)}
		if eur := rates["EUR"]; eur > 0 {
			parts = append(parts, fmt.Sprintf("1 Euro (EUR) = R$ %.2f", brl/eur))
		}
		if gbp := rates["GBP"]; gbp > 0 {
			parts = append(parts, fmt.Sprintf("1 Libra (GBP) = R$ %.2f", brl/gbp))
		}
		snippet := strings.Join(parts, " | ")
		if refDate != "" {
			snippet += fmt.Sprintf(" (atualização: %s)", refDate)
		}
		out = append(out, webSource{
			Title:   "Cotação Atualizada de Moedas (USD / EUR / GBP em Reais)",
			URL:     sourceURL,
			Snippet: snippet,
		})
	}

	if containsAny(lower, "bitcoin", "btc", "ethereum", "cripto") {
		if body, err := httpGetSearch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=brl,usd"); err == nil {
			var cg map[string]map[string]float64
			if json.Unmarshal(body, &cg) == nil {
				var cParts []string
				if btc, ok := cg["bitcoin"]; ok && btc["brl"] > 0 {
					cParts = append(cParts, fmt.Sprintf("Bitcoin (BTC): R$ %.0f (US$ %.0f)", btc["brl"], btc["usd"]))
				}
				if eth, ok := cg["ethereum"]; ok && eth["brl"] > 0 {
					cParts = append(cParts, fmt.Sprintf("Ethereum (ETH): R$ %.0f (US$ %.0f)", eth["brl"], eth["usd"]))
				}
				if len(cParts) > 0 {
					out = append(out, webSource{
						Title:   "Cotação Cripto em Tempo Real (CoinGecko)",
						URL:     "https://www.coingecko.com/pt",
						Snippet: strings.Join(cParts, " | "),
					})
				}
			}
		}
	}

	return out
}

func parseDuckDuckGo(page string) []webSource {
	results := []webSource{}
	for _, m := range ddgPattern.FindAllStringSubmatch(page, -1) {
		link := html.UnescapeString(m[1])
		if strings.HasPrefix(link, "//") {
			link = "https:" + link
		}
		if u, err := url.Parse(link); err == nil && u.Query().Get("uddg") != "" {
			link = u.Query().Get("uddg")
		}
		if strings.Contains(link, "duckduckgo.com/y.js") {
			continue
		}
		title := cleanHTML(m[2])
		snippet := cleanHTML(m[3])
		if title != "" && snippet != "" {
			results = append(results, webSource{title, link, snippet})
		}
		if len(results) == maxSearchResults {
			break
		}
	}
	return results
}

func searchGoogleNews(query string) []webSource {
	body, err := httpGetSearch("https://news.google.com/rss/search?q=" + url.QueryEscape(query) + "&hl=pt-BR&gl=BR&ceid=BR:pt-419")
	if err != nil {
		return nil
	}
	var rss struct {
		Items []struct {
			Title       string `xml:"title"`
			Link        string `xml:"link"`
			PubDate     string `xml:"pubDate"`
			Description string `xml:"description"`
		} `xml:"channel>item"`
	}
	if xml.Unmarshal(body, &rss) != nil {
		return nil
	}
	var results []webSource
	for _, item := range rss.Items {
		title := cleanHTML(item.Title)
		snippet := cleanHTML(item.Description)
		if snippet == "" || snippet == title {
			snippet = title
		}
		if item.PubDate != "" {
			snippet = fmt.Sprintf("[%s] %s", item.PubDate, snippet)
		}
		if title != "" {
			results = append(results, webSource{title, item.Link, snippet})
		}
		if len(results) == maxSearchResults {
			break
		}
	}
	return results
}

func searchWikipedia(query string) ([]webSource, error) {
	body, err := httpGetSearch("https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=4&srsearch=" + url.QueryEscape(query))
	if err != nil {
		return nil, err
	}
	var data struct {
		Query struct {
			Search []struct {
				Title   string `json:"title"`
				Snippet string `json:"snippet"`
			} `json:"search"`
		} `json:"query"`
	}
	if err := json.Unmarshal(body, &data); err != nil {
		return nil, err
	}
	results := []webSource{}
	for _, item := range data.Query.Search {
		link := "https://pt.wikipedia.org/wiki/" + url.PathEscape(strings.ReplaceAll(item.Title, " ", "_"))
		results = append(results, webSource{item.Title, link, cleanHTML(item.Snippet)})
	}
	return results, nil
}

func handleSearch(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	fail := func(status int, msg string) {
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(map[string]any{"error": msg, "results": []webSource{}})
	}

	var in struct {
		Query   string `json:"query"`
		Enabled bool   `json:"enabled"`
	}
	if r.Method != http.MethodPost || json.NewDecoder(r.Body).Decode(&in) != nil {
		fail(http.StatusBadRequest, "Pedido invalido.")
		return
	}
	query := strings.TrimSpace(in.Query)
	if !in.Enabled || query == "" {
		fail(http.StatusBadRequest, "Pesquisa desativada ou vazia.")
		return
	}

	lower := strings.ToLower(query)
	results := []webSource{}

	// 1. Relogio do sistema para perguntas sobre data e hora
	if containsAny(lower, "que dia", "dia é hoje", "dia e hoje", "data de hoje", "data atual", "que horas", "dia da semana") {
		nowStr := formatDateTimePT(time.Now())
		results = append(results, webSource{
			Title:   "Data e Hora Atual do Sistema",
			URL:     "http://127.0.0.1",
			Snippet: "Hoje é " + nowStr + ".",
		})
	}

	// 2. Cotacoes em tempo real (dolar, euro, libra, cripto)
	results = append(results, fetchLiveRates(lower)...)

	// 3. DuckDuckGo HTML -> fallback Google Noticias PT-BR -> fallback Wikipedia PT-BR
	webHits := []webSource{}
	if page, err := httpGetSearch("https://html.duckduckgo.com/html/?kl=br-pt&q=" + url.QueryEscape(query)); err == nil {
		webHits = parseDuckDuckGo(string(page))
	}
	if len(webHits) == 0 {
		webHits = searchGoogleNews(query)
	}
	if len(webHits) == 0 && len(results) == 0 {
		if wiki, err := searchWikipedia(query); err == nil {
			webHits = wiki
		}
	}

	for _, hit := range webHits {
		if len(results) >= maxSearchResults {
			break
		}
		results = append(results, hit)
	}

	_ = json.NewEncoder(w).Encode(map[string]any{"query": query, "results": results})
}
