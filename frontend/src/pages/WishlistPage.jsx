
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import Navbar from "../components/layout/Navbar";
import Footer from "../components/layout/Footer";

import { products, categories } from "../utils/products";
import useCartStore from "../store/cartStore";

import "../styles/products.css";
import "../styles/wishlist.css";

/* =========================================
   ICONS - SAME AS SHOP PAGE
========================================= */

function HeartIcon({ filled = false }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
        fill={filled ? "currentColor" : "none"}
      />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 3h2l2.2 12.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 7H6" />
      <circle cx="10" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

/* =========================================
   WISHLIST PAGE
========================================= */

export default function WishlistPage() {

  const cartItems = useCartStore((state) => state.items);
  const addToCart = useCartStore((state) => state.addToCart);
  const updateQuantity = useCartStore((state) => state.updateQuantity);

  const getCartItem = (productId) =>
    cartItems.find((item) => item.id === productId);


  // Temporary frontend demo:
  // First four products appear as saved products.
  const [wishlistIds, setWishlistIds] = useState(
    () => products.slice(0, 4).map((product) => product.id)
  );

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("default");

  /* ---------------------------------------
     REMOVE FROM WISHLIST
  --------------------------------------- */

  const removeFromWishlist = (productId) => {
    setWishlistIds((previous) =>
      previous.filter((id) => id !== productId)
    );
  };

  /* ---------------------------------------
   ADD TO CART - SHARED CART STORE
--------------------------------------- */

  const handleAddToCart = (product) => {
    if (product.stock <= 0) return;
    addToCart(product);
  };

  /* ---------------------------------------
     FILTER WISHLIST PRODUCTS
  --------------------------------------- */

  const filteredProducts = useMemo(() => {

    let result = products.filter((product) =>
      wishlistIds.includes(product.id)
    );

    if (category !== "All") {
      result = result.filter(
        (product) => product.category === category
      );
    }

    if (search.trim()) {
      result = result.filter((product) =>
        product.name
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    }

    if (sort === "price-low") {
      result.sort((a, b) => a.price - b.price);

    } else if (sort === "price-high") {
      result.sort((a, b) => b.price - a.price);

    } else if (sort === "name") {
      result.sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }

    return result;

  }, [wishlistIds, category, search, sort]);

  /* ---------------------------------------
     CLEAR FILTERS
  --------------------------------------- */

  const clearFilters = () => {
    setCategory("All");
    setSearch("");
    setSort("default");
  };

  /* =======================================
     RENDER
  ======================================= */

  return (
    <>
      <Navbar />

      <main className="shop-page wishlist-page">

        <div className="shop-container">

          {/* =================================
              WISHLIST TOOLBAR
          ================================= */}

          <section className="shop-toolbar">

            <div className="shop-toolbar-title">

              <h2>
                MY WISHLIST <span>COLLECTION</span>
              </h2>

              <p>
                Your favourite products in one place
                {" Â· "}
                {wishlistIds.length} Saved Items
              </p>

            </div>

            <div className="shop-toolbar-right">

              {/* SEARCH */}

              <div className="shop-search">

                <SearchIcon />

                <input
                  type="search"
                  placeholder="Search wishlist..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

              </div>

              {/* CATEGORY */}

              <div className="shop-category">

                <label htmlFor="wishlist-category">
                  Category
                </label>

                <select
                  id="wishlist-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >

                  {categories.map((item) => (
                    <option key={item} value={item}>
                      {item === "All"
                        ? "All Categories"
                        : item}
                    </option>
                  ))}

                </select>

              </div>

              {/* SORT */}

              <div className="shop-sort">

                <label htmlFor="wishlist-sort">
                  Sort By
                </label>

                <select
                  id="wishlist-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                >

                  <option value="default">Default</option>

                  <option value="price-low">
                    Price: Low to High
                  </option>

                  <option value="price-high">
                    Price: High to Low
                  </option>

                  <option value="name">
                    Name: A to Z
                  </option>

                </select>

              </div>

            </div>

          </section>

          {/* =================================
              WISHLIST INFORMATION
          ================================= */}

          <div className="wishlist-info">

            <div>
              <h3>
                Saved Products
                <span> ({wishlistIds.length})</span>
              </h3>

              <p>
                Products you've added to your wishlist
              </p>
            </div>

            {wishlistIds.length > 0 && (
              <button
                type="button"
                className="wishlist-clear-btn"
                onClick={() => setWishlistIds([])}
              >
                <HeartIcon filled />
                Clear Wishlist
              </button>
            )}

          </div>

          {/* =================================
              PRODUCTS GRID
          ================================= */}

          {filteredProducts.length > 0 ? (

            <section className="products-grid">

              {filteredProducts.map((product) => {

                const cartItem = getCartItem(product.id);

                return (

                  <article
                    className="product-card"
                    key={product.id}
                  >

                    {/* PRODUCT IMAGE */}

                    <div className="product-image">

                      <Link
                        to={`/product/${product.id}`}
                        className="product-image-link"
                        aria-label={`View ${product.name}`}
                      >

                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                          />
                        ) : (
                          <span className="product-image-symbol">
                            {String(product.id).padStart(2, "0")}
                          </span>
                        )}

                      </Link>

                      {/* STOCK STATUS */}

                      <span
                        className={`product-stock ${
                          product.stock <= 0
                            ? "out-of-stock"
                            : ""
                        }`}
                      >
                        {product.stock > 0
                          ? "In Stock"
                          : "Out of Stock"}
                      </span>

                      {/* REMOVE FROM WISHLIST */}

                      <button
                        type="button"
                        className="product-wishlist active"
                        onClick={() =>
                          removeFromWishlist(product.id)
                        }
                        aria-label={`Remove ${product.name} from wishlist`}
                        title="Remove from wishlist"
                      >
                        <HeartIcon filled />
                      </button>

                    </div>

                    {/* PRODUCT DETAILS */}

                    <div className="product-details">

                      <span className="product-category">
                        {product.category}
                      </span>

                      <Link
                        to={`/product/${product.id}`}
                        className="product-title-link"
                      >
                        <h3>{product.name}</h3>
                      </Link>

                      {/* PRICE */}

                      <div className="product-card-bottom">

  <span className="product-price">
    ₹{product.price.toLocaleString("en-IN")}
  </span>

  {cartItem && (
    <div className="cart-quantity-control">
      <button
        type="button"
        onClick={() =>
          updateQuantity(
            product.id,
            cartItem.quantity - 1,
            product.stock
          )
        }
        aria-label="Decrease quantity"
      >
        −
      </button>

      <span>{cartItem.quantity}</span>

      <button
        type="button"
        onClick={() =>
          updateQuantity(
            product.id,
            cartItem.quantity + 1,
            product.stock
          )
        }
        disabled={cartItem.quantity >= product.stock}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  )}

</div>

                      {/* ADD TO CART */}

{product.stock <= 0 ? (
  <button type="button" className="add-cart-btn" disabled>
    <CartIcon />
    <span>Out of Stock</span>
  </button>
) : cartItem ? (
  <Link to="/cart" className="add-cart-btn added">
    <CartIcon />
    <span>Go to Cart</span>
  </Link>
) : (
  <button
    type="button"
    className="add-cart-btn"
    onClick={() => handleAddToCart(product)}
  >
    <CartIcon />
    <span>Add to Cart</span>
  </button>
)}

                    </div>

                  </article>

                );

              })}

            </section>

          ) : (

            /* =================================
               EMPTY WISHLIST / NO RESULTS
            ================================= */

            <div className="shop-empty">

              <HeartIcon />

              <h3>
                {wishlistIds.length === 0
                  ? "Your wishlist is empty"
                  : "No products found"}
              </h3>

              <p>
                {wishlistIds.length === 0
                  ? "Explore our collection and save your favourite products."
                  : "Try changing your search or category filters."}
              </p>

              {wishlistIds.length === 0 ? (
                <Link
                  to="/shop"
                  className="wishlist-shop-link"
                >
                  Explore Products â†’
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={clearFilters}
                >
                  Clear Filters
                </button>
              )}

            </div>

          )}

        </div>

      </main>

      <Footer />
    </>
  );
}


